package com.schoolpay.service;

import com.schoolpay.AbstractPostgresIT;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@Transactional
class IncidentIT extends AbstractPostgresIT {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    static final String PATH="/api/security/incidents";

    @Test void rejectsTenantAccess() throws Exception {
        for (String role : new String[]{"PARENT","SCHOOL_ADMIN"}) {
            String auth="Bearer "+sessionToken("0911223344","PARENT".equals(role) ? 0L : 1L,role,817L);
            mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isNotFound());
            mvc.perform(post(PATH+"/scan").header("Authorization",auth)).andExpect(status().isNotFound());
            mvc.perform(post(PATH+"/1/resolve").header("Authorization",auth)
                    .contentType("application/json").content("{\"reference\":\"CASE-123\"}"))
                    .andExpect(status().isNotFound());
        }
    }

    @Test void repeatedScansAndResolutionAreIdempotentUntilNewEvidence() throws Exception {
        String auth="Bearer "+sessionToken("0911223345",0L,"SUPER_ADMIN",818L);
        db.update("delete from operations_incidents");
        String failure="insert into reconciliation_runs(started_at,status,error_message) values(now(),'FAILED','sensitive')";
        db.update(failure);
        for (int i=0;i<2;i++)
            mvc.perform(post(PATH+"/scan").header("Authorization",auth)).andExpect(status().isOk());
        String matching=" from operations_incidents where signal='RECONCILIATION_FAILURE' and severity='CRITICAL'";
        long id=db.queryForObject("select id"+matching,Long.class);
        mvc.perform(get(PATH).header("Authorization",auth)).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("sensitive"))));
        var resolve=post(PATH+"/"+id+"/resolve").header("Authorization",auth)
                .contentType("application/json").content("{\"reference\":\"CASE-123\"}");
        mvc.perform(resolve).andExpect(status().isOk());
        assertEquals(818L,db.queryForObject("select resolved_by"+matching+" and case_reference='CASE-123'",Long.class));
        mvc.perform(post(PATH+"/scan").header("Authorization",auth)).andExpect(status().isOk());
        assertEquals(1,db.queryForObject("select count(*)"+matching,Integer.class));
        db.update(failure);
        mvc.perform(post(PATH+"/scan").header("Authorization",auth)).andExpect(status().isOk());
        assertEquals(2,db.queryForObject("select count(*)"+matching,Integer.class));
        mvc.perform(resolve).andExpect(status().isConflict());
    }
}
