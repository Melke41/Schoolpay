package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.PaymentStateMachine;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

public class ConcurrentPaymentConfirmationIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentStateMachine paymentStateMachine;

    @Autowired
    private com.schoolpay.repository.StudentChargeRepository studentChargeRepository;

    private School school;
    private FeeType feeType;
    private final List<Payment> pendingPayments = new ArrayList<>();

    @BeforeEach
    void setUp() {
        if (dataSource instanceof HikariDataSource hikari) {
            hikari.setMaximumPoolSize(3);
            hikari.setConnectionTimeout(5000); // 5 sec timeout to detect deadlock quickly
        }

        school = schoolRepository.save(School.builder()
                .name("Pool Constrained School")
                .phone("0911776655")
                .subscriptionStatus("ACTIVE")
                .build());

        feeType = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Tuition Fee")
                .amount(new BigDecimal("1500.00"))
                .type("TUITION")
                .academicYear("2026")
                .isActive(true)
                .build());

        pendingPayments.clear();
        for (int i = 1; i <= 20; i++) {
            Student s = studentRepository.save(Student.builder()
                    .school(school)
                    .fullName("Concurrent Student " + i)
                    .grade("Grade 5")
                    .parentName("Parent " + i)
                    .parentPhone("09120000" + (i < 10 ? "0" + i : i))
                    .isActive(true)
                    .build());

            Payment p = paymentRepository.save(Payment.builder()
                    .school(school)
                    .student(s)
                    .feeType(feeType)
                    .amount(new BigDecimal("1500.00"))
                    .paymentMethod("TELEBIRR")
                    .txRef("TX-CONCUR-" + i + "-" + System.currentTimeMillis())
                    .status("PENDING")
                    .month(10)
                    .year(2026)
                    .build());
            pendingPayments.add(p);
        }
    }

    @Test
    @DisplayName("20 concurrent payment confirmations with Hikari pool max-size 3 do NOT deadlock or time out")
    void twentyConcurrentPaymentConfirmationsWithSmallPoolDoNotDeadlock() throws Exception {
        int threadCount = 20;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<Boolean>> futures = new ArrayList<>();

        for (Payment payment : pendingPayments) {
            futures.add(executor.submit(() -> {
                readyLatch.countDown();
                // Wait for all 20 threads to be ready so they fire concurrently
                startLatch.await();
                Payment latest = paymentRepository.findById(payment.getId()).orElseThrow();
                paymentStateMachine.transition(latest, com.schoolpay.model.PaymentStatus.PAID, com.schoolpay.model.PaymentTransitionSource.WEBHOOK, "CONFIRMED");
                return true;
            }));
        }

        // Wait until all threads are prepped
        assertTrue(readyLatch.await(5, TimeUnit.SECONDS));
        startLatch.countDown(); // Fire all 20 simultaneously

        // Assert all 20 complete without ConnectionTimeoutException or deadlock within 15 seconds
        for (Future<Boolean> f : futures) {
            assertTrue(f.get(15, TimeUnit.SECONDS), "Payment confirmation must succeed without deadlock");
        }

        executor.shutdown();

        // Verify in DB that all 20 payments are PAID and linked to charges
        for (Payment p : pendingPayments) {
            Payment updated = paymentRepository.findById(p.getId()).orElseThrow();
            assertEquals("PAID", updated.getStatus());
            assertNotNull(updated.getCharge(), "Payment must be linked to a charge");
            com.schoolpay.model.StudentCharge charge = studentChargeRepository.findById(updated.getCharge().getId()).orElseThrow();
            assertEquals(new BigDecimal("1500.00"), charge.getAmountPaid());
            assertEquals(com.schoolpay.model.ChargeStatus.PAID, charge.getStatus());
        }
    }
}
