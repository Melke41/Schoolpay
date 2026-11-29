package com.schoolpay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.ReviewRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationRequest;
import com.schoolpay.service.EmailService;
import com.schoolpay.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
public class SchoolRegistrationEmailIntegrationTest extends AbstractPostgresIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private EmailService emailService;

    @Autowired
    private JwtUtil jwtUtil;

    private String superAdminToken;
    private static final AtomicInteger COUNTER = new AtomicInteger(100);

    private static RequestPostProcessor uniqueIp() {
        int id = COUNTER.incrementAndGet();
        return request -> {
            request.setRemoteAddr("10.89." + (id / 250) + "." + (id % 250));
            return request;
        };
    }

    @BeforeEach
    void setUp() {
        superAdminToken = jwtUtil.generateToken("0911990003", 0L, "SUPER_ADMIN", 9003L);
        emailService.clearSentEmails();
    }

    @Test
    @DisplayName("Public school registration with valid contactEmail dispatches confirmation email and records SentEmailRecord")
    void testRegistrationSubmission_DispatchesReceivedEmail() throws Exception {
        int idx = COUNTER.incrementAndGet();
        String schoolPhone = String.format("0914%06d", idx);
        String contactPhone = String.format("0915%06d", idx);
        String email = "director" + idx + "@oromia-academy.et";

        SchoolRegistrationRequest request = SchoolRegistrationRequest.builder()
                .schoolName("Oromia Excellence Academy " + idx)
                .schoolAddress("Bole Subcity, Addis Ababa")
                .schoolPhone(schoolPhone)
                .schoolType("PRIVATE")
                .estimatedStudentCount(350)
                .city("Addis Ababa")
                .region("Addis Ababa")
                .contactName("Alemayehu Bekele")
                .contactPhone(contactPhone)
                .contactEmail(email)
                .contactRole("Headmaster")
                .build();

        MvcResult result = mockMvc.perform(post("/api/register/school")
                        .with(uniqueIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.contactEmail").value(email))
                .andReturn();

        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        long registrationId = root.path("data").path("id").asLong();

        EmailService.SentEmailRecord lastEmail = emailService.getLastSentEmail();
        assertNotNull(lastEmail, "Email must be recorded upon registration submission");
        assertEquals(email, lastEmail.getTo());
        assertTrue(lastEmail.getSubject().contains("SchoolPay Registration Received"));
        assertTrue(lastEmail.getSubject().contains("REG-" + registrationId));
        assertTrue(lastEmail.getHtmlBody().contains("Oromia Excellence Academy " + idx));
        assertTrue(lastEmail.getHtmlBody().contains("Alemayehu Bekele"));
        assertTrue(lastEmail.getHtmlBody().contains("REG-" + registrationId));
        assertTrue(lastEmail.getTextBody().contains("REG-" + registrationId));
    }

    @Test
    @DisplayName("Public school registration with invalid email format returns 400 Bad Request and does not send email")
    void testRegistrationSubmission_InvalidEmail_ReturnsBadRequest() throws Exception {
        int idx = COUNTER.incrementAndGet();
        String schoolPhone = String.format("0914%06d", idx);
        String contactPhone = String.format("0915%06d", idx);

        SchoolRegistrationRequest request = SchoolRegistrationRequest.builder()
                .schoolName("Invalid Email Academy " + idx)
                .schoolAddress("Bole, Addis Ababa")
                .schoolPhone(schoolPhone)
                .schoolType("PRIVATE")
                .estimatedStudentCount(200)
                .city("Addis Ababa")
                .region("Addis Ababa")
                .contactName("Tadesse")
                .contactPhone(contactPhone)
                .contactEmail("invalid-email-format")
                .contactRole("Director")
                .build();

        mockMvc.perform(post("/api/register/school")
                        .with(uniqueIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());

        assertEquals(0, emailService.getSentEmailList().size(), "No email should be recorded on validation failure");
    }

    @Test
    @DisplayName("Super admin registration approval triggers approval email with temporary password, admin phone, and portal link")
    void testRegistrationApproval_DispatchesApprovalEmailWithCredentials() throws Exception {
        int idx = COUNTER.incrementAndGet();
        String schoolPhone = String.format("0914%06d", idx);
        String contactPhone = String.format("0915%06d", idx);
        String email = "principal" + idx + "@tigray-edu.et";

        SchoolRegistrationRequest regRequest = SchoolRegistrationRequest.builder()
                .schoolName("Tigray Highland School " + idx)
                .schoolAddress("Mekelle, Tigray")
                .schoolPhone(schoolPhone)
                .schoolType("PRIVATE")
                .estimatedStudentCount(400)
                .city("Mekelle")
                .region("Tigray")
                .contactName("Almaz Gebre")
                .contactPhone(contactPhone)
                .contactEmail(email)
                .contactRole("Principal")
                .build();

        MvcResult regResult = mockMvc.perform(post("/api/register/school")
                        .with(uniqueIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regRequest)))
                .andExpect(status().isOk())
                .andReturn();

        long registrationId = objectMapper.readTree(regResult.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // Clear sent email from submission so we specifically verify the approval email
        emailService.clearSentEmails();

        ReviewRegistrationRequest approveRequest = ReviewRegistrationRequest.builder()
                .action("APPROVE")
                .trialDays(30)
                .subscriptionAmount(BigDecimal.valueOf(1500))
                .build();

        MvcResult approveResult = mockMvc.perform(put("/api/superadmin/registrations/" + registrationId + "/review")
                        .with(uniqueIp())
                        .header("Authorization", "Bearer " + superAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(approveRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andReturn();

        String tempPassword = objectMapper.readTree(approveResult.getResponse().getContentAsString())
                .path("data").path("tempPassword").asText();
        assertNotNull(tempPassword);
        assertTrue(tempPassword.startsWith("SP"), "Temporary password should follow SP###### format");

        EmailService.SentEmailRecord approvalEmail = emailService.getLastSentEmail();
        assertNotNull(approvalEmail, "Approval email must be dispatched");
        assertEquals(email, approvalEmail.getTo());
        assertTrue(approvalEmail.getSubject().contains("Registration Approved for Tigray Highland School " + idx));
        assertTrue(approvalEmail.getHtmlBody().contains(tempPassword), "HTML body must contain temporary password");
        assertTrue(approvalEmail.getHtmlBody().contains(contactPhone), "HTML body must contain login admin phone");
        assertTrue(approvalEmail.getHtmlBody().contains("https://schoolpay.et/login"), "HTML body must contain portal login link");
        assertTrue(approvalEmail.getTextBody().contains(tempPassword), "Text body must contain temporary password");
        assertTrue(approvalEmail.getTextBody().contains(contactPhone), "Text body must contain login admin phone");
        assertTrue(approvalEmail.getTextBody().contains("https://schoolpay.et/login"), "Text body must contain portal login link");
    }

    @Test
    @DisplayName("Super admin registration rejection triggers rejection email containing rejection reason")
    void testRegistrationRejection_DispatchesRejectionEmailWithReason() throws Exception {
        int idx = COUNTER.incrementAndGet();
        String schoolPhone = String.format("0914%06d", idx);
        String contactPhone = String.format("0915%06d", idx);
        String email = "founder" + idx + "@somali-inst.et";

        SchoolRegistrationRequest regRequest = SchoolRegistrationRequest.builder()
                .schoolName("Somali Institute " + idx)
                .schoolAddress("Jigjiga, Somali")
                .schoolPhone(schoolPhone)
                .schoolType("PRIVATE")
                .estimatedStudentCount(150)
                .city("Jigjiga")
                .region("Somali")
                .contactName("Hassan Mohamed")
                .contactPhone(contactPhone)
                .contactEmail(email)
                .contactRole("Director")
                .build();

        MvcResult regResult = mockMvc.perform(post("/api/register/school")
                        .with(uniqueIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regRequest)))
                .andExpect(status().isOk())
                .andReturn();

        long registrationId = objectMapper.readTree(regResult.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        emailService.clearSentEmails();

        String rejectionReason = "Official school accreditation documents are unverified";
        ReviewRegistrationRequest rejectRequest = ReviewRegistrationRequest.builder()
                .action("REJECT")
                .rejectionReason(rejectionReason)
                .build();

        mockMvc.perform(put("/api/superadmin/registrations/" + registrationId + "/review")
                        .with(uniqueIp())
                        .header("Authorization", "Bearer " + superAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(rejectRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("REJECTED"))
                .andExpect(jsonPath("$.data.rejectionReason").value(rejectionReason));

        EmailService.SentEmailRecord rejectionEmail = emailService.getLastSentEmail();
        assertNotNull(rejectionEmail, "Rejection email must be dispatched");
        assertEquals(email, rejectionEmail.getTo());
        assertTrue(rejectionEmail.getSubject().contains("Update regarding your SchoolPay Registration"));
        assertTrue(rejectionEmail.getSubject().contains("Somali Institute " + idx));
        assertTrue(rejectionEmail.getHtmlBody().contains(rejectionReason), "HTML body must contain the rejection reason");
        assertTrue(rejectionEmail.getTextBody().contains(rejectionReason), "Text body must contain the rejection reason");
    }
}
