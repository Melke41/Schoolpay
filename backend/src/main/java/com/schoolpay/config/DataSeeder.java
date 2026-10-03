package com.schoolpay.config;

import com.schoolpay.model.Admin;
import com.schoolpay.repository.AdminRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private final AdminRepository adminRepository;
    private final BCryptPasswordEncoder passwordEncoder;
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    @Override
    public void run(String... args) throws Exception {
        try {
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
        } catch (Exception e) {
            log.warn("Skipping data seeding — database not ready: {}", e.getMessage());
        }
    }
}
