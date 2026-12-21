package com.schoolpay;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.repository.SubscriptionRepository;
import com.schoolpay.service.SubscriptionService;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;

@Transactional
class EnrollmentBillingIT extends AbstractPostgresIT {
    @Autowired SubscriptionService billing;
    @Autowired SchoolRepository schools;
    @Autowired StudentRepository students;
    @Autowired SubscriptionRepository invoices;
    @Autowired PaymentConfig config;
    @Autowired com.schoolpay.service.SubscriptionInvoiceService pdf;

    @Test void trialAndFrozenAmounts() throws Exception {
        assertEquals(0, config.getChapaDefaultFeePercent().signum());
        LocalDate today = DueDateCalculator.getTodayInAddis();
        int m = today.getMonthValue(), y = today.getYear();
        School trial = schools.save(School.builder().name("Trial test").subscriptionStatus("TRIAL")
                .trialThrough(today).subscriptionEndDate(today).build());
        School active = schools.save(School.builder().name("Enrollment test").subscriptionStatus("ACTIVE").build());
        School custom = schools.save(School.builder().name("Agreed price").subscriptionStatus("ACTIVE")
                .fixedMonthlyRate(new BigDecimal("2250.00")).build());
        for (int i = 0; i < 252; i++) {
            students.save(Student.builder().school(active).grade("1").fullName("Demo " + i)
                    .parentName("Example").parentPhone("0911000000").isActive(i != 0).build());
        }
        assertEquals("NOT_ISSUED",billing.getCurrentSubscription(active.getId(),m,y).getStatus());
        billing.generateMonthlySubscriptionsForAllSchools(m,y);
        assertEquals("TRIAL",billing.getCurrentSubscription(trial.getId(),m,y).getStatus());
        assertTrue(invoices.findBySchoolId(trial.getId()).isEmpty());
        assertEquals(new BigDecimal("2250.00"),billing.getCurrentSubscription(custom.getId(),m,y).getAmount());
        students.save(Student.builder().school(active).grade("1").fullName("Late admission")
                .parentName("Example").parentPhone("0911000001").build());
        billing.generateMonthlySubscriptionsForAllSchools(m,y);
        assertEquals(1,invoices.findBySchoolId(active.getId()).size());
        var invoice = billing.getCurrentSubscription(active.getId(),m,y);
        assertEquals(251L,invoice.getActiveStudents());
        assertEquals(new BigDecimal("1505.00"),invoice.getAmount());
        assertEquals(today.withDayOfMonth(1),invoice.getServiceFrom());
        var issued = invoices.findById(invoice.getId()).orElseThrow();
        issued.setStatus("PAID");
        invoices.saveAndFlush(issued);
        var reader = new com.lowagie.text.pdf.PdfReader(pdf.generateInvoice(invoice.getId(), active.getId()));
        try {
            String text = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader).getTextFromPage(1);
            assertTrue(text.contains("251 active students"));
        } finally {
            reader.close();
        }
    }
}
