package com.schoolpay.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.exception.ConflictException;
import com.schoolpay.identity.PasswordPolicy;
import com.schoolpay.model.Admin;
import com.schoolpay.model.Parent;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.ParentRepository;
import org.apache.commons.codec.binary.Base32;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@TestPropertySource(properties={"STAFF_MFA_REQUIRED=true","STAFF_MFA_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="})
class IdentityRecoveryIT extends AbstractPostgresIT {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired AdminRepository admins;
    @Autowired ParentRepository parents;
    @Autowired BCryptPasswordEncoder bcrypt;
    @Autowired JdbcTemplate db;

    private ResultActions send(String endpoint,String token,Map<String,String> values) throws Exception {
        var request=post("/api/"+endpoint).contentType("application/json").content(mapper.writeValueAsBytes(values));
        if(token!=null)request.header("Authorization","Bearer "+token);
        return mvc.perform(request);
    }
    private JsonNode read(ResultActions result) throws Exception {
        return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }
    private String otp(String setup,int offset) {
        return StaffFactor.code(new Base32().decode(setup),Instant.now().getEpochSecond()/30+offset);
    }
    @Test void passphraseBounds(){
        assertThrows(ConflictException.class,()->PasswordPolicy.validate("password12345",null));
        assertThrows(ConflictException.class,()->PasswordPolicy.validate("secure-phrase-0911100022","0911100022"));
        assertThrows(ConflictException.class,()->PasswordPolicy.validate("A phrase "+"ሀ".repeat(23),null));
        PasswordPolicy.validate("Garden row of green tomatoes",null);
    }
    @Test void guardianRecoveryIsSingleUse() throws Exception {
        String phone="0911448811";
        var parent=parents.save(Parent.builder().phone(phone).name("Recovery").pinHash(bcrypt.encode("8912")).isActive(true).build());
        try{
            String session=sessionToken(phone,0L,"PARENT",parent.getId());
            var key=read(send("security/identity",session,Map.of("password","8912"))).get("recovery").get(0).asText();
            var request=Map.of("phone",phone,"pin","7598","recoveryCode",key);
            read(send("auth/parent-login",null,request));
            send("auth/parent-login",null,request).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/security/identity").header("Authorization","Bearer "+session)).andExpect(status().isUnauthorized());
        }finally{
            db.update("delete from refresh_tokens where user_phone=?",phone);
            parents.deleteById(parent.getId());
        }
    }
    @Test void invitationAndFactorReplacement() throws Exception {
        String phone="0911448812",invite="temporary-test-only",password="My new test phrase";
        var admin=admins.save(Admin.builder().phone(phone).name("Identity").role("SUPER_ADMIN").isActive(true)
                .passwordHash(bcrypt.encode(invite)).temporaryPasswordExpires(Instant.now().plusSeconds(600)).build());
        try{
            var first=read(send("auth/login",null,Map.of("phone",phone,"password",invite))).get("data");
            assertEquals("PASSWORD",first.get("mfaStep").asText());
            assertFalse(first.hasNonNull("token"));
            var setup=read(send("auth/login",null,Map.of("phone",phone,"password",invite,"newPassword",password)))
                    .get("data").get("setupKey").asText();
            var result=read(send("auth/login",null,Map.of("phone",phone,"password",invite,"newPassword",password,
                    "factorCode",otp(setup,-1)))).get("data");
            String session=result.get("token").asText();
            assertEquals(1,db.queryForObject("select count(*) from admins where phone=? and temporary_password_expires is null",Integer.class,phone));
            String backup=result.get("recoveryCodes").get(0).asText();
            var next=read(send("security/identity",session,Map.of("password",password,"code",backup))).get("setup").asText();
            var fresh=read(send("security/identity",session,Map.of("password",password,"confirmation",otp(next,-1))));
            assertEquals(8,fresh.get("recovery").size());
            mvc.perform(get("/api/security/identity").header("Authorization","Bearer "+session)).andExpect(status().isUnauthorized());
            var recovered=read(send("auth/login",null,Map.of("phone",phone,"password","Replacement test only",
                    "factorCode",otp(next,0),"recoveryCode",fresh.get("recovery").get(0).asText()))).get("data");
            assertEquals(8,recovered.get("recoveryCodes").size());
        }finally{
            db.update("delete from refresh_tokens where user_phone=?",phone);
            admins.deleteById(admin.getId());
        }
    }
}
