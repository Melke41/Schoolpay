package com.schoolpay.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import org.apache.commons.codec.binary.Base32;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@TestPropertySource(properties={"STAFF_MFA_REQUIRED=true","STAFF_MFA_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="})
class StaffIdentityIT extends AbstractPostgresIT {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired SchoolRepository schools;
    @Autowired AdminRepository admins;
    @Autowired FeeTypeRepository fees;
    @Autowired StudentRepository students;
    @Autowired PaymentRepository payments;
    @Autowired ParentRepository parents;
    @Autowired BCryptPasswordEncoder encoder;
    @Autowired JdbcTemplate db;

    @Test void productionRequiresKey() {
        var env=new org.springframework.mock.env.MockEnvironment();
        env.setActiveProfiles("prod");
        assertThrows(IllegalStateException.class,()->new StaffFactor(db,env,"",false));
        assertTrue(new StaffFactor(db,env,java.util.Base64.getEncoder().encodeToString(new byte[32]),false).required());
    }

    @Test void standardTimeCode() {
        assertEquals("287082",StaffFactor.code("12345678901234567890".getBytes(java.nio.charset.StandardCharsets.US_ASCII),1));
    }

    private ResultActions login(String phone,String factor) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(mapper.writeValueAsBytes(Map.of("phone",phone,"password","Example-test-only-123","factorCode",factor))));
    }
    private JsonNode body(ResultActions result) throws Exception {
        return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
    }
    private ResultActions change(String token,String action,long subject) throws Exception {
        return mvc.perform(post("/api/security/changes").header("Authorization","Bearer "+token).contentType("application/json")
                .content(mapper.writeValueAsBytes(Map.of("action",action,"subject",subject,"phone","0911888833",
                        "evidence","TEST-123","password","Example-test-only-123"))));
    }
    private ResultActions devices(String token) throws Exception {
        return mvc.perform(get("/api/security/sessions").header("Authorization","Bearer "+token));
    }
    private ResultActions partial(String token,long payment,String reference,String principal) throws Exception {
        return mvc.perform(post("/api/security/changes").header("Authorization","Bearer "+token).contentType("application/json")
                .content(mapper.writeValueAsBytes(Map.of("action","CASH_REVERSAL","subject",payment,"principal",principal,
                        "evidence",reference,"password","Example-test-only-123"))));
    }

    @Test void partialCorrectionsRequireIndependentCurrentReviewWithinPrincipal() throws Exception {
        var school=schools.save(School.builder().phone("0911888911").name("Correction fixture").subscriptionStatus("ACTIVE").build());
        long sid=school.getId();
        var hash=encoder.encode("Example-test-only-123");
        try {
            var maker=admins.save(Admin.builder().school(school).phone("0911888911").name("Requester")
                    .role("SCHOOL_ADMIN").passwordHash(hash).build());
            var reviewer=admins.save(Admin.builder().school(school).phone("0911888922").name("Reviewer")
                    .role("SCHOOL_ADMIN").passwordHash(hash).build());
            var recorder=admins.save(Admin.builder().school(school).phone("0911888933").name("Recorder")
                    .role("SCHOOL_ADMIN").passwordHash(hash).build());
            String first=sessionToken(maker.getPhone(),sid,"SCHOOL_ADMIN",maker.getId());
            String second=sessionToken(reviewer.getPhone(),sid,"SCHOOL_ADMIN",reviewer.getId());
            String third=sessionToken(recorder.getPhone(),sid,"SCHOOL_ADMIN",recorder.getId());
            var student=students.save(Student.builder().school(school).grade("Grade 4").fullName("Test student")
                    .parentPhone("0911888944").parentName("Guardian").isActive(true).hasBus(false).build());
            var fee=fees.save(FeeType.builder().school(school).name("Fee").type("TUITION").amount(BigDecimal.TEN)
                    .academicYear("2026").isActive(true).build());
            long payment=payments.save(Payment.builder().school(school).student(student).feeType(fee).amount(BigDecimal.TEN)
                    .status("PAID").paymentMethod("CASH").recordedBy(recorder).month(2).year(2026).build()).getId();
            String latest="select max(id) from correction_requests where school_id=?";
            partial(first,payment,"CASE-1","0.001").andExpect(status().isBadRequest());
            partial(first,payment,"CASE-1","10.01").andExpect(status().isConflict());
            change(first,"REFUND",payment).andExpect(status().isConflict());
            partial(first,payment,"CASE-1","4.25").andExpect(status().isOk());
            partial(first,payment,"CASE-2","1.00").andExpect(status().isConflict());
            long review=db.queryForObject(latest,Long.class,sid);
            change(third,"APPROVE",review).andExpect(status().isConflict());
            change(second,"APPROVE",review).andExpect(status().isOk());
            change(second,"APPROVE",review).andExpect(status().isConflict());
            partial(first,payment,"CASE-1","4.25").andExpect(status().isConflict());
            partial(first,payment,"CASE-2","5.76").andExpect(status().isConflict());
            partial(first,payment,"CASE-2","5.75").andExpect(status().isOk());
            long pending=db.queryForObject(latest,Long.class,sid);
            db.update("update payments set payment_month=3 where id=?",payment);
            change(second,"APPROVE",pending).andExpect(status().isConflict());
            change(second,"REJECT",pending).andExpect(status().isOk());
            assertEquals(0,new BigDecimal("4.25").compareTo(db.queryForObject("""
                    select sum(r.principal) from correction_requests r join correction_decisions d on d.request_id=r.id
                    where r.school_id=? and d.decision='APPROVE'
                    """,BigDecimal.class,sid)));
            assertEquals(0,BigDecimal.TEN.compareTo(payments.findById(payment).orElseThrow().getAmount()));
        } finally {
            db.execute("TRUNCATE TABLE payment_journal");
            for(String table:java.util.List.of("security_events","correction_decisions","correction_requests","payments",
                    "students","fee_types","admins","refresh_tokens"))
                db.update("delete from "+table+" where school_id=?",sid);
            db.update("delete from schools where id=?",sid);
        }
    }

    @Test void enrollmentRotationAndSchoolReview() throws Exception {
        var school=schools.save(School.builder().phone("0911888811").name("Security fixture").subscriptionStatus("ACTIVE").build());
        long sid=school.getId();
        var hash=encoder.encode("Example-test-only-123");
        var director=admins.save(Admin.builder().school(school).phone("0911888811").name("Director")
                .role("SCHOOL_ADMIN").passwordHash(hash).build());
        var second=admins.save(Admin.builder().school(school).phone("0911888822").name("Reviewer")
                .role("SCHOOL_ADMIN").passwordHash(hash).build());
        try {
            var setup=body(login(director.getPhone(),"").andExpect(header().doesNotExist("Set-Cookie")));
            assertEquals("SETUP",setup.get("mfaStep").asText());
            assertFalse(setup.hasNonNull("token"));
            String code=StaffFactor.code(new Base32().decode(setup.get("setupKey").asText()),Instant.now().getEpochSecond()/30);
            var verified=login(director.getPhone(),code);
            var data=body(verified);
            String recovery=data.get("recoveryCodes").get(0).asText();
            assertEquals(8,data.get("recoveryCodes").size());
            var cookie=verified.andReturn().getResponse().getCookie("schoolpay_refresh");
            assertNotNull(cookie);
            assertTrue(cookie.isHttpOnly());
            assertEquals(1,db.queryForObject("select count(*) from refresh_tokens where token=?",Integer.class,StaffFactor.digest(cookie.getValue())));
            var renewed=body(mvc.perform(post("/api/auth/refresh").cookie(cookie).header("Origin","https://schoolpay.et")
                    .contentType("application/json").content(mapper.writeValueAsBytes(Map.of("sessionId",data.get("sessionId"))))));
            assertEquals(data.get("sessionId"),renewed.get("sessionId"));
            String token=renewed.get("token").asText();
            String backup=body(login(director.getPhone(),recovery)).get("token").asText();
            login(director.getPhone(),recovery).andExpect(status().isUnauthorized());
            devices(token).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
            mvc.perform(delete("/api/security/sessions/"+data.get("sessionId").asText()).header("Authorization","Bearer "+backup))
                    .andExpect(status().isOk());
            devices(token).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/security/overview").header("Authorization","Bearer "+backup))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.members.length()").value(2));

            mvc.perform(get("/api/security/overview").header("Authorization","Bearer "+sessionToken("0911888800",0L,"SUPER_ADMIN",8800L)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.failedDay").isNumber());
            var guardian=parents.save(Parent.builder().name("Guardian").phone("0911888833").pinHash(hash).isActive(true).build());
            var student=students.save(Student.builder().school(school).grade("Grade 4").fullName("Test student")
                    .parentPhone(guardian.getPhone()).parentName("Guardian").isActive(true).hasBus(false).build());
            change(backup,"LINK",student.getId()).andExpect(status().isOk());
            assertEquals(guardian.getId(),db.queryForObject("select parent_id from students where id=?",Long.class,student.getId()));
            var guardianSession=sessionToken(guardian.getPhone(),0L,"PARENT",guardian.getId());
            change(backup,"UNLINK",student.getId()).andExpect(status().isOk());
            devices(guardianSession).andExpect(status().isUnauthorized());

            var fee=fees.save(FeeType.builder().school(school).name("Fee").type("TUITION").amount(BigDecimal.TEN)
                    .academicYear("2026").isActive(true).build());
            var payment=payments.save(Payment.builder().school(school).student(student).feeType(fee).amount(BigDecimal.TEN)
                    .status("PAID").paymentMethod("CBE").month(2).year(2026).txRef("TEST-REVIEW-1").build());
            change(backup,"REFUND",payment.getId()).andExpect(status().isOk());
            long review=db.queryForObject("select id from correction_requests where school_id=?",Long.class,sid);
            change(backup,"APPROVE",review).andExpect(status().isConflict());
            String other=sessionToken(second.getPhone(),sid,"SCHOOL_ADMIN",second.getId());
            change(other,"APPROVE",review).andExpect(status().isOk());
            assertEquals("PAID",payments.findById(payment.getId()).orElseThrow().getStatus());
            change(backup,"CASHIER",second.getId()).andExpect(status().isOk());
            devices(other).andExpect(status().isUnauthorized());
            var setup2=body(login(second.getPhone(),""));
            var code2=StaffFactor.code(new Base32().decode(setup2.get("setupKey").asText()),Instant.now().getEpochSecond()/30);
            var cashier=body(login(second.getPhone(),code2));
            assertEquals("CASHIER",cashier.get("staffProfile").asText());
            String credentials="Bearer "+cashier.get("token").asText();
            mvc.perform(get("/api/admin/students").header("Authorization",credentials)).andExpect(status().isOk());
            mvc.perform(get("/api/admin/audit-logs").header("Authorization",credentials)).andExpect(status().isForbidden());
            mvc.perform(get("/api/security/overview").header("Authorization",credentials))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.members").doesNotExist());
            db.update("update refresh_tokens set last_activity=now()-interval '16 minutes' where user_id=? and user_role='SCHOOL_ADMIN'",director.getId());
            devices(backup).andExpect(status().isUnauthorized());
        } finally {
            db.execute("TRUNCATE TABLE payment_journal");
            for(String table:java.util.List.of("security_events","correction_decisions","correction_requests","payments",
                    "students","fee_types","admins","refresh_tokens"))
                db.update("delete from "+table+" where school_id=?",sid);
            db.update("delete from parents where phone='0911888833'");
            db.update("delete from schools where id=?",sid);
        }
    }
}
