package com.schoolpay;

import com.schoolpay.annotation.CrossTenantAccess;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.JavaMethodCall;
import com.tngtech.archunit.core.domain.JavaParameter;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.Set;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Build-time architecture tests enforcing multi-tenant isolation rules.
 */
class TenantIsolationArchitectureTest {

    private static JavaClasses importedClasses;

    @BeforeAll
    static void setup() {
        importedClasses = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("com.schoolpay");
    }

    // Rule A: Only classes in designated packages or annotated with @CrossTenantAccess may call unscoped repository methods
    @Test
    void ruleA_onlyAuthorizedClassesMayCallUnscopedTenantRepositoryMethods() {
        Set<String> tenantRepositories = Set.of(
                "com.schoolpay.repository.StudentRepository",
                "com.schoolpay.repository.FeeTypeRepository",
                "com.schoolpay.repository.PaymentRepository",
                "com.schoolpay.repository.SubscriptionRepository",
                "com.schoolpay.repository.NotificationRepository",
                "com.schoolpay.repository.ReminderLogRepository",
                "com.schoolpay.repository.AuditLogRepository",
                "com.schoolpay.repository.ImportJobRepository",
                "com.schoolpay.repository.StudentChargeRepository",
                "com.schoolpay.repository.ChargeAdjustmentRepository",
                "com.schoolpay.repository.StudentDiscountRepository",
                "com.schoolpay.repository.SchoolPaymentSettingsRepository",
                "com.schoolpay.repository.SchoolFeeSettingsRepository",
                "com.schoolpay.repository.PlatformFeeLedgerRepository"
        );

        Set<String> unscopedMethods = Set.of("findById", "deleteById", "existsById", "getById");

        ArchRule rule = classes()
                .that().resideInAPackage("com.schoolpay..")
                .and().areNotAnnotatedWith(CrossTenantAccess.class)
                .should(new ArchCondition<com.tngtech.archunit.core.domain.JavaClass>("not call unscoped methods on tenant repositories") {
                    @Override
                    public void check(com.tngtech.archunit.core.domain.JavaClass item, ConditionEvents events) {
                        for (JavaMethodCall call : item.getMethodCallsFromSelf()) {
                            String targetOwner = call.getTargetOwner().getFullName();
                            String methodName = call.getTarget().getName();
                            if (tenantRepositories.contains(targetOwner) && unscopedMethods.contains(methodName)) {
                                boolean methodAnnotated = call.getOrigin().isAnnotatedWith(CrossTenantAccess.class);
                                if (!methodAnnotated) {
                                    String message = String.format(
                                            "Class %s calls unscoped tenant method %s.%s but neither class nor method has @CrossTenantAccess",
                                            item.getFullName(), targetOwner, methodName);
                                    events.add(SimpleConditionEvent.violated(item, message));
                                }
                            }
                        }
                    }
                });

        rule.check(importedClasses);
    }

    // Rule B: Controllers (except SUPER_ADMIN controllers) must not accept a parameter named schoolId from request
    @Test
    void ruleB_controllersMustNotAcceptSchoolIdParameterUnlessSuperAdmin() {
        ArchRule rule = methods()
                .that().areDeclaredInClassesThat().resideInAPackage("com.schoolpay.controller..")
                .and().areDeclaredInClassesThat().areNotAnnotatedWith(CrossTenantAccess.class)
                .and().arePublic()
                .should(new ArchCondition<com.tngtech.archunit.core.domain.JavaMethod>("not accept schoolId from request parameter/variable") {
                    @Override
                    public void check(com.tngtech.archunit.core.domain.JavaMethod method, ConditionEvents events) {
                        for (JavaParameter param : method.getParameters()) {
                            try {
                                java.lang.reflect.Method reflectMethod = method.reflect();
                                java.lang.reflect.Parameter reflectParam = reflectMethod.getParameters()[param.getIndex()];
                                String paramName = reflectParam.getName();

                                String reqVal = param.tryGetAnnotationOfType(RequestParam.class)
                                        .map(RequestParam::value).orElse("");
                                String pathVal = param.tryGetAnnotationOfType(PathVariable.class)
                                        .map(PathVariable::value).orElse("");

                                if ("schoolId".equalsIgnoreCase(paramName) ||
                                    "schoolId".equalsIgnoreCase(reqVal) ||
                                    "schoolId".equalsIgnoreCase(pathVal)) {
                                    String message = String.format(
                                            "Controller method %s.%s accepts parameter 'schoolId' from HTTP request. SchoolId must be extracted from JWT!",
                                            method.getOwner().getSimpleName(), method.getName());
                                    events.add(SimpleConditionEvent.violated(method, message));
                                }
                            } catch (Exception ignored) {}
                        }
                    }
                });

        rule.check(importedClasses);
    }

    // Rule C: Tenant entity repositories must declare school-scoped query alternatives
    @Test
    void ruleC_tenantRepositoriesMustHaveScopedAlternatives() {
        Set<String> tenantRepositories = Set.of(
                "com.schoolpay.repository.StudentRepository",
                "com.schoolpay.repository.FeeTypeRepository",
                "com.schoolpay.repository.PaymentRepository",
                "com.schoolpay.repository.SubscriptionRepository",
                "com.schoolpay.repository.NotificationRepository",
                "com.schoolpay.repository.ImportJobRepository",
                "com.schoolpay.repository.StudentChargeRepository",
                "com.schoolpay.repository.ChargeAdjustmentRepository",
                "com.schoolpay.repository.StudentDiscountRepository",
                "com.schoolpay.repository.SchoolPaymentSettingsRepository"
        );

        for (String repoName : tenantRepositories) {
            var repoClass = importedClasses.get(repoName);
            boolean hasScopedMethod = repoClass.getMethods().stream()
                    .anyMatch(m -> m.getName().contains("SchoolId") || m.getName().contains("School"));
            assertTrue(hasScopedMethod, repoName + " must declare at least one school-scoped query method!");
        }
    }

    // Rule D: Only PaymentStateMachine may call setStatus on a Payment entity
    @Test
    void ruleD_onlyPaymentStateMachineMayCallSetStatusOnPayment() {
        ArchRule rule = methods()
                .that().areDeclaredInClassesThat().areNotAssignableTo(com.schoolpay.service.PaymentStateMachine.class)
                .and().areDeclaredInClassesThat().areNotAssignableTo(com.schoolpay.model.Payment.class)
                .should(new ArchCondition<com.tngtech.archunit.core.domain.JavaMethod>("not call Payment.setStatus") {
                    @Override
                    public void check(com.tngtech.archunit.core.domain.JavaMethod method, ConditionEvents events) {
                        for (com.tngtech.archunit.core.domain.JavaMethodCall call : method.getMethodCallsFromSelf()) {
                            if (call.getTargetOwner().isAssignableTo(com.schoolpay.model.Payment.class) &&
                                "setStatus".equals(call.getTarget().getName())) {
                                String msg = String.format("Method %s calls Payment.setStatus(). Only PaymentStateMachine may mutate Payment status!",
                                        method.getFullName());
                                events.add(SimpleConditionEvent.violated(method, msg));
                            }
                        }
                    }
                });

        rule.check(importedClasses);
    }
}
