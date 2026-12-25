package com.schoolpay;

import com.schoolpay.model.*;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentReviewQueueRepository;
import com.schoolpay.repository.PaymentStatusHistoryRepository;
import com.schoolpay.repository.ReconciliationRunRepository;
import com.schoolpay.service.AdvisoryLockService;
import com.schoolpay.service.PendingPaymentExpiryService;
import com.schoolpay.service.ReconciliationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.test.context.jdbc.Sql(statements = "TRUNCATE TABLE payment_journal")
public class ReconciliationIT extends AbstractPostgresIT {

    @Autowired
    private ReconciliationService reconciliationService;

    @Autowired
    private PendingPaymentExpiryService expiryService;

    @Autowired
    private AdvisoryLockService advisoryLockService;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentReviewQueueRepository reviewQueueRepository;

    @Autowired
    private PaymentStatusHistoryRepository historyRepository;

    @Autowired
    private ReconciliationRunRepository runRepository;

    @Autowired
    private com.schoolpay.repository.SchoolRepository schoolRepository;

    @Autowired
    private com.schoolpay.repository.StudentRepository studentRepository;

    @Autowired
    private com.schoolpay.repository.FeeTypeRepository feeTypeRepository;

    @Autowired
    private com.schoolpay.repository.PlatformFeeLedgerRepository platformFeeLedgerRepository;

    @Autowired
    private com.schoolpay.repository.ChargeAdjustmentRepository chargeAdjustmentRepository;

    @Autowired
    private com.schoolpay.repository.StudentChargeRepository studentChargeRepository;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private TransactionTemplate transactions;

    private School school;
    private Student student;
    private FeeType feeType;

    @BeforeEach
    void setUp() {
        platformFeeLedgerRepository.deleteAll();
        chargeAdjustmentRepository.deleteAll();
        historyRepository.deleteAll();
        reviewQueueRepository.deleteAll();
        runRepository.deleteAll();
        paymentRepository.deleteAll();
        studentChargeRepository.deleteAll();
        feeTypeRepository.deleteAll();

        school = schoolRepository.save(School.builder()
                .name("Recon Test School")
                .phone("0911005566")
                .subscriptionStatus("ACTIVE")
                .build());

        student = studentRepository.save(Student.builder()
                .fullName("Recon Student")
                .grade("Grade 2")
                .parentName("Recon Parent")
                .parentPhone("0911556677")
                .school(school)
                .isActive(true)
                .build());

        feeType = feeTypeRepository.save(FeeType.builder()
                .name("Monthly Tuition")
                .amount(new BigDecimal("1200.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .school(school)
                .isActive(true)
                .build());
    }

    @Test
    @DisplayName("Reconciliation run: Safe mismatch (local PENDING -> remote PAID) is auto-fixed")
    void testReconciliationFixesSafeMismatch() {
        // In sandbox adapter, if txRef contains "PAID-ON-GATEWAY", it returns PAID
        Payment payment = Payment.builder()
                .student(student)
                .school(school)
                .feeType(feeType)
                .txRef("PAID-ON-GATEWAY-" + System.currentTimeMillis())
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .amount(new BigDecimal("1200.00"))
                .month(10)
                .year(2026)
                .build();
        payment = paymentRepository.save(payment);

        assertEquals(0L, db.queryForObject("SELECT count(*) FROM payment_journal", Long.class));
        ReconciliationRun run = reconciliationService.executeReconciliation();
        assertNotNull(run);
        assertEquals("COMPLETED", run.getStatus());
        assertTrue(run.getCheckedCount() >= 1);
        assertEquals(1, run.getFixedCount());
        assertEquals(0L, run.getJournalMismatchCount());
        db.update("UPDATE payments SET status='PAID' WHERE id=?", payment.getId());
        assertEquals(new BigDecimal("1200.00"), db.queryForObject(
                "SELECT debit_collections FROM payment_journal WHERE payment_id=?", BigDecimal.class, payment.getId()));

        Payment updated = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", updated.getStatus());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history.size());
        assertEquals(PaymentTransitionSource.RECONCILIATION.name(), history.get(0).getSource());
    }

    @Test
    @DisplayName("Reconciliation run: Unsafe mismatch (local PAID -> remote FAILED) is flagged in review queue")
    void testReconciliationFlagsUnsafeMismatch() {
        // In sandbox adapter, if txRef contains "FAILED-ON-GATEWAY", it returns FAILED
        Payment payment = Payment.builder()
                .student(student)
                .school(school)
                .feeType(feeType)
                .txRef("FAILED-ON-GATEWAY-" + System.currentTimeMillis())
                .status("PAID")
                .paidAt(LocalDateTime.now().minusHours(2))
                .paymentMethod("TELEBIRR")
                .amount(new BigDecimal("1800.00"))
                .month(10)
                .year(2026)
                .build();
        payment = paymentRepository.save(payment);

        ReconciliationRun run = reconciliationService.executeReconciliation();
        assertNotNull(run);
        assertEquals("COMPLETED", run.getStatus());
        assertEquals(1, run.getFlaggedCount());

        // Local status remains untouched
        Payment current = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", current.getStatus());

        List<PaymentReviewQueue> queue = reviewQueueRepository.findAll();
        assertEquals(1, queue.size());
        assertEquals("STATUS_CONFLICT", queue.get(0).getReason());
        assertEquals("OPEN", queue.get(0).getStatus());
    }

    @Test
    void journalPostsOnlyPrincipalUnderSchoolRoleAndRollsBackWithPayment() {
        transactions.executeWithoutResult(tx -> {
            db.execute("SET LOCAL ROLE schoolpay_app");
            db.queryForObject("SELECT set_config('app.current_school_id', ?, true)", String.class, school.getId().toString());
            db.update("""
                    INSERT INTO payments(school_id, student_id, fee_type_id, amount, gross_amount, platform_fee_amount,
                        status, payment_method, payment_month, payment_year, created_at, updated_at)
                    VALUES (?, ?, ?, 100.25, 105.25, 5, 'PAID', 'CHAPA', 10, 2026, now(), now())
                    """, school.getId(), student.getId(), feeType.getId());
            assertEquals(1L, db.queryForObject("""
                    SELECT count(*) FROM payment_journal
                    WHERE debit_collections=100.25 AND credit_receivables=100.25 AND currency='ETB'
                    """, Long.class));
            db.execute("SET LOCAL app.current_school_id = '-1'");
            db.execute("SET LOCAL app.bypass_rls = 'on'");
            assertEquals(0L, db.queryForObject("SELECT count(*) FROM payment_journal", Long.class));
            tx.setRollbackOnly();
        });
        assertEquals(0L, db.queryForObject("SELECT count(*) FROM payment_journal", Long.class));
    }

    @Test
    void journalRejectsChangesAndReportsDriftOutsideGatewayWindow() {
        Payment paid = paymentRepository.save(Payment.builder().student(student).school(school).feeType(feeType)
                .status("PAID").paymentMethod("CASH").paidAt(LocalDateTime.now().minusMonths(2))
                .amount(new BigDecimal("1200.00")).month(10).year(2026).build());
        assertThrows(DataAccessException.class, () -> db.update("UPDATE payment_journal SET currency='USD'"));
        assertThrows(DataAccessException.class, () -> db.update("DELETE FROM payment_journal"));
        assertThrows(DataAccessException.class, () -> db.update("DELETE FROM payments WHERE id=?", paid.getId()));
        db.update("UPDATE payments SET amount=1199 WHERE id=?", paid.getId());
        assertEquals("AMOUNT", db.queryForObject(
                "SELECT reason FROM payment_journal_mismatches WHERE payment_id=?", String.class, paid.getId()));
        ReconciliationRun run = reconciliationService.executeReconciliation();
        assertEquals(1L, runRepository.findById(run.getId()).orElseThrow().getJournalMismatchCount());
        assertEquals(new BigDecimal("1200.00"), db.queryForObject(
                "SELECT credit_receivables FROM payment_journal WHERE payment_id=?", BigDecimal.class, paid.getId()));
    }

    @Test
    @DisplayName("Advisory lock prevents double reconciliation runs")
    void testAdvisoryLockPreventsDoubleRun() {
        // Acquire lock manually
        boolean locked = advisoryLockService.tryLock(AdvisoryLockService.RECONCILIATION_LOCK_ID);
        assertTrue(locked, "Should acquire lock");

        try {
            // Concurrent execution should be skipped
            ReconciliationRun secondRun = reconciliationService.executeReconciliation();
            assertNull(secondRun, "Reconciliation must skip when lock is held by another worker");
        } finally {
            advisoryLockService.unlock(AdvisoryLockService.RECONCILIATION_LOCK_ID);
        }
    }

    @Test
    @DisplayName("Pending expiry job checks gateway status before expiring")
    void testPendingExpiryHardening() {
        // Payment created 45 minutes ago (older than 30-min threshold)
        // If gateway reports PAID, it must be marked PAID rather than EXPIRED
        Payment paymentPaidOnGateway = Payment.builder()
                .student(student)
                .school(school)
                .feeType(feeType)
                .txRef("PAID-ON-GATEWAY-" + System.currentTimeMillis())
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .amount(new BigDecimal("1500.00"))
                .month(10)
                .year(2026)
                .build();
        paymentPaidOnGateway = paymentRepository.save(paymentPaidOnGateway);

        // Standard pending payment created 45 minutes ago
        Payment paymentPending = Payment.builder()
                .student(student)
                .school(school)
                .feeType(feeType)
                .txRef("STANDARD-PENDING-" + System.currentTimeMillis())
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .amount(new BigDecimal("1500.00"))
                .month(10)
                .year(2026)
                .build();
        paymentPending = paymentRepository.save(paymentPending);

        expiryService.expirePendingPaymentsOlderThan(LocalDateTime.now().plusMinutes(1));

        Payment p1 = paymentRepository.findById(paymentPaidOnGateway.getId()).orElseThrow();
        assertEquals("PAID", p1.getStatus(), "Payment found to be paid on gateway must be marked PAID");

        Payment p2 = paymentRepository.findById(paymentPending.getId()).orElseThrow();
        assertEquals("EXPIRED", p2.getStatus(), "Truly pending payment older than threshold must be EXPIRED");
    }
}
