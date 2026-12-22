package com.schoolpay;

import com.schoolpay.dto.CollectionClose.*;
import com.schoolpay.exception.ConflictException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.CollectionCloseService;
import com.schoolpay.service.CollectionMatcher;
import jakarta.validation.Validator;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static java.math.BigDecimal.ZERO;

@Transactional
class CollectionCloseIT extends AbstractPostgresIT {
    @Autowired CollectionCloseService service;
    @Autowired SchoolRepository schools;
    @Autowired AdminRepository admins;
    @Autowired StudentRepository students;
    @Autowired StudentChargeRepository charges;
    @Autowired FeeTypeRepository fees;
    @Autowired PaymentRepository payments;
    @Autowired com.schoolpay.service.ReceiptNoticeStore notices;
    @Autowired ParentRepository parents;
    @Autowired Validator validator;
    @Autowired JdbcTemplate db;
    private final LocalDate day = DueDateCalculator.getTodayInAddis();
    private long school, maker, reviewer;
    private Payment payment;
    private final BigDecimal amount = new BigDecimal("100.00");
    private final Statement row = new Statement("CHAPA","REF-10",amount,new BigDecimal("1.25"),"B1");
    private final Deposit deposit = new Deposit("B1","BANK-1",new BigDecimal("98.75"));
    private final Evidence complete = new Evidence(ZERO,List.of(row),List.of(deposit));

    private long staff(School site,String phone) {
        return admins.saveAndFlush(Admin.builder().school(site).name("Test staff").role("SCHOOL_ADMIN")
                .passwordHash("unused").phone(phone).build()).getId();
    }

    @BeforeEach void setup() {
        var site = schools.save(School.builder().name("Close test").subscriptionStatus("ACTIVE").build());
        school = site.getId();
        maker = staff(site,"0912112345");
        reviewer = staff(site,"0912112346");
        var student = students.save(Student.builder().school(site).grade("1").fullName("Example")
                .parentName("Example").parentPhone("0911000000").build());
        var fee = fees.save(FeeType.builder().name("Tuition").school(site).amount(amount)
                .type("TUITION").academicYear("2026").build());
        var charge = charges.save(StudentCharge.builder().school(site).student(student).feeType(fee)
                .month(1).year(2026).status(ChargeStatus.PAID).amountDue(amount).amountPaid(amount).baseAmount(amount).build());
        payment = payments.saveAndFlush(Payment.builder().school(site).student(student).feeType(fee)
                .charge(charge).appliedToCharge(true).amount(amount).status("PAID").txRef("REF-10")
                .month(1).year(2026).paymentMethod("CHAPA").paidAt(day.atStartOfDay(ZoneId.of("Africa/Addis_Ababa"))
                        .withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime()).build());
    }

    private Request request(View view,Evidence data) {
        return new Request(view.snapshot(),view.history().size(),"Statement checked",day,data);
    }

    private void queue() {
        var guardian = parents.saveAndFlush(Parent.builder().phone("0911000000").pinHash("unused").build());
        payment.getStudent().setParent(guardian);
        students.saveAndFlush(payment.getStudent());
        notices.enqueue(payment);
        notices.enqueue(payment);
    }

    @Test void deduplicateAndStopAfterThreeDefiniteRejections() {
        queue();
        for (int i=1;i<=3;i++) {
            var jobs = notices.claim(school);
            assertEquals(1,jobs.size());
            var job = jobs.get(0);
            assertEquals("0911000000",job.phone());
            assertEquals(i,job.attempt());
            assertTrue(notices.claim(school).isEmpty());
            notices.finish(school,job,com.schoolpay.service.NotificationService.Dispatch.REJECTED);
            assertTrue(notices.claim(school).isEmpty());
            db.update("update receipt_notices set next_attempt=now() where payment_id=?",payment.getId());
        }
        assertTrue(notices.claim(school).isEmpty());
        assertEquals("FAILED",service.view(school,maker,day,null).notices().get(0).state());
        assertEquals("PAID",payment.getStatus());
    }

    @Test void interruptedDeliveryNeedsReviewInsteadOfAutomaticResend() {
        queue();
        var original = notices.claim(school).get(0);
        db.update("update receipt_notices set updated_at=now()-interval '6 minutes' where payment_id=?",payment.getId());
        assertTrue(notices.claim(school).isEmpty());
        notices.finish(school,original,com.schoolpay.service.NotificationService.Dispatch.ACCEPTED);
        assertEquals("UNCERTAIN",service.view(school,maker,day,null).notices().get(0).state());
    }

    @Test void changedGuardianSkipsDelivery() {
        queue();
        payment.getStudent().setParent(null);
        students.saveAndFlush(payment.getStudent());
        var job = notices.claim(school).get(0);
        assertNull(job.phone());
        notices.finish(school,job,com.schoolpay.service.NotificationService.Dispatch.UNCERTAIN);
        assertEquals("SKIPPED",service.view(school,maker,day,null).notices().get(0).state());
    }

    @Test void compareSaveCorrectAndApprove() {
        var view = service.view(school,maker,day,null);
        assertEquals(1,view.receipts().size());
        assertTrue(service.preview(school,maker,day,view.snapshot(),complete).issues().isEmpty());
        assertTrue(service.queue(school,maker).isEmpty());
        var missing = new Evidence(new BigDecimal("0.01"),List.of(row),List.of());
        var first = service.submit(school,maker,day,request(view,missing));
        assertEquals(2,first.saved().entry().issueCount());
        assertEquals(1,service.queue(school,reviewer).size());
        assertThrows(ConflictException.class,()->service.approve(school,reviewer,day,first.saved().entry().id()));
        assertThrows(ConflictException.class,()->service.submit(school,maker,day,request(view,complete)));
        var revised = service.submit(school,maker,day,request(first,complete));
        var id = revised.saved().entry().id();
        assertThrows(ConflictException.class,()->service.approve(school,maker,day,id));
        assertThrows(ConflictException.class,()->service.approve(school,reviewer,day,first.saved().entry().id()));
        var approved = service.approve(school,reviewer,day,id);
        assertEquals(reviewer,approved.saved().entry().approvedBy());
        assertTrue(service.queue(school,maker).isEmpty());
        assertEquals(2,service.view(school,maker,day,1).saved().entry().issueCount());
        assertThrows(ConflictException.class,()->service.approve(school,reviewer,day,id));
        assertEquals(3,db.queryForObject("select count(*) from audit_logs where school_id=? and resource_type='COLLECTION_CLOSE'",Integer.class,school));
    }

    @Test void snapshotRejectsLateChangesAndReusedDeposits() {
        var view = service.view(school,maker,day,null);
        long id = service.submit(school,maker,day,request(view,complete)).saved().entry().id();
        payment.setPaidAt(payment.getPaidAt().minusSeconds(1));
        payments.saveAndFlush(payment);
        assertTrue(service.view(school,maker,day,null).changed());
        assertThrows(ConflictException.class,()->service.approve(school,reviewer,day,id));
        var yesterday = day.minusDays(1);
        var earlier = service.view(school,maker,yesterday,null);
        assertEquals(1,earlier.receipts().size());
        assertThrows(ConflictException.class,()->service.submit(school,maker,yesterday,request(earlier,complete)));
        assertThrows(ConflictException.class,()->service.preview(school,maker,day,view.snapshot(),complete));
    }

    @Test void differentSchoolAndInvalidDates() {
        var other = schools.save(School.builder().name("Other").subscriptionStatus("ACTIVE").build());
        long outside = staff(other,"0912112347");
        assertThrows(TenantAccessException.class,()->service.view(school,outside,day,null));
        assertTrue(service.view(other.getId(),outside,day,null).receipts().isEmpty());
        assertThrows(IllegalArgumentException.class,()->service.view(school,maker,day.plusDays(1),null));
        assertFalse(validator.validate(new Evidence(new BigDecimal("1.001"),List.of(row),List.of())).isEmpty());
        assertFalse(validator.validate(new Evidence(ZERO,List.of(new Statement("CHAPA","=BAD",amount,ZERO,"B")),List.of())).isEmpty());
    }

    @Test void workedExampleAndBatchDifferences() {
        var rows = List.of(
                new Receipt(1,1,11L,true,"CHAPA","A","ETB",new BigDecimal("1400"),new BigDecimal("1435"),new BigDecimal("35")),
                new Receipt(2,2,12L,true,"CASH",null,"ETB",new BigDecimal("600"),new BigDecimal("600"),ZERO),
                new Receipt(3,3,13L,true,"CHAPA","C","ETB",new BigDecimal("800"),new BigDecimal("820"),new BigDecimal("20")));
        var statements = List.of(
                new Statement("CHAPA","A",new BigDecimal("1435"),new BigDecimal("35"),"B1"),
                new Statement("CHAPA","C",new BigDecimal("820"),new BigDecimal("20"),"B2"));
        var exact = List.of(new Deposit("B1","BANK1",new BigDecimal("1400")),new Deposit("B2","BANK2",new BigDecimal("800")));
        var shifted = List.of(new Deposit("B1","BANK1",new BigDecimal("1399")),new Deposit("B2","BANK2",new BigDecimal("801")));
        var result = CollectionMatcher.compare(rows,new Evidence(new BigDecimal("600"),statements,exact));
        assertTrue(result.issues().isEmpty());
        assertEquals(new BigDecimal("2200"),result.expectedNet());
        assertEquals(new BigDecimal("2800"),result.deposited().add(result.cashExpected()));
        assertEquals(2,CollectionMatcher.compare(rows,new Evidence(new BigDecimal("600"),statements,shifted)).issues().size());
    }

    @Test void schoolReviewQueueAndApprovalUseSameScope() {
        var other = schools.save(School.builder().name("Another school").subscriptionStatus("ACTIVE").build());
        long outside = staff(other,"0912112348");
        var first = service.submit(school,maker,day,request(service.view(school,maker,day,null),complete));
        assertTrue(service.queue(other.getId(),outside).isEmpty());
        assertThrows(TenantAccessException.class,()->service.approve(school,outside,day,first.saved().entry().id()));
        assertThrows(TenantAccessException.class,()->service.preview(school,outside,day,first.snapshot(),complete));
        assertThrows(TenantAccessException.class,()->service.submit(school,outside,day,request(first,complete)));
        assertThrows(ConflictException.class,()->service.approve(other.getId(),outside,day,first.saved().entry().id()));
    }

    @Test void cashAndOffsettingErrorsRemainVisible() {
        var cash = new Receipt(1,1,1L,true,"CASH",null,"ETB",amount,amount,ZERO);
        assertTrue(CollectionMatcher.compare(List.of(cash),new Evidence(amount,List.of(),List.of())).issues().isEmpty());
        var mismatch = new Statement("CHAPA","OTHER",amount,row.deductions(),"B1");
        var rows = service.view(school,maker,day,null).receipts();
        assertEquals(2,CollectionMatcher.compare(rows,new Evidence(ZERO,List.of(mismatch),List.of(deposit))).issues().size());
        assertThrows(IllegalArgumentException.class,()->CollectionMatcher.compare(rows,new Evidence(ZERO,List.of(row,row),List.of())));
        assertThrows(IllegalArgumentException.class,()->CollectionMatcher.compare(rows,new Evidence(ZERO,List.of(row),List.of(deposit,deposit))));
    }
}
