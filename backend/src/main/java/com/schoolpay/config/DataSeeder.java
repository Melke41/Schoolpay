package com.schoolpay.config;

import com.schoolpay.model.Admin;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private final AdminRepository adminRepository;
    private final SchoolRepository schoolRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final BCryptPasswordEncoder passwordEncoder;
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    @Value("${app.seed-test-data:true}")
    private boolean seedTestData;

    @Override
    public void run(String... args) throws Exception {
        try {
            seedSuperAdmin();

            if (seedTestData) {
                seedTestSchoolAndStudents();
                log.info("Test data seeded (app.seed-test-data=true)");
            } else {
                log.info("Test data skipped (app.seed-test-data=false)");
            }
        } catch (Exception e) {
            log.warn("Skipping data seeding — database not ready: {}", e.getMessage());
        }
    }

    private void seedSuperAdmin() {
        boolean superAdminExists = adminRepository.findAll().stream()
                .anyMatch(admin -> "SUPER_ADMIN".equals(admin.getRole()));

        if (!superAdminExists) {
            Admin superAdmin = Admin.builder()
                    .name("Super Admin")
                    .phone("0900000000")
                    .passwordHash(passwordEncoder.encode("Admin@2024!"))
                    .role("SUPER_ADMIN")
                    .school(null)
                    .isActive(true)
                    .build();
            adminRepository.save(superAdmin);
            log.info("Super admin seeded successfully");
        }
    }

    private void seedTestSchoolAndStudents() {
        if (schoolRepository.count() == 0) {
            School school = School.builder()
                    .name("Bole Community School")
                    .address("Bole, Addis Ababa")
                    .phone("0116000001")
                    .city("Addis Ababa")
                    .region("Addis Ababa")
                    .subscriptionStatus("ACTIVE")
                    .build();
            School savedSchool = schoolRepository.save(school);

            Admin schoolAdmin = Admin.builder()
                    .name("School Admin")
                    .phone("0911000002")
                    .passwordHash(passwordEncoder.encode("Admin@123!"))
                    .role("SCHOOL_ADMIN")
                    .school(savedSchool)
                    .isActive(true)
                    .build();
            adminRepository.save(schoolAdmin);

            Admin schoolAdmin3 = Admin.builder()
                    .name("Bole Academy Admin")
                    .phone("0911000003")
                    .passwordHash(passwordEncoder.encode("Admin@123!"))
                    .role("SCHOOL_ADMIN")
                    .school(savedSchool)
                    .isActive(true)
                    .build();
            adminRepository.save(schoolAdmin3);

            FeeType feeType = FeeType.builder()
                    .school(savedSchool)
                    .name("Grade 5 Tuition")
                    .amount(new BigDecimal("1500.00"))
                    .type("TUITION")
                    .academicYear("2024/2025")
                    .isActive(true)
                    .build();
            feeTypeRepository.save(feeType);

            Student student = Student.builder()
                    .school(savedSchool)
                    .fullName("Abebe Kebede")
                    .grade("Grade 5")
                    .parentName("Kebede Tessema")
                    .parentPhone("0911111111")
                    .hasBus(true)
                    .isActive(true)
                    .build();
            studentRepository.save(student);

            log.info("Sample school, admin, fee type, and student seeded successfully");
        }
    }
}
