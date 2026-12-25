package com.schoolpay;

import com.schoolpay.config.ScheduledTasks;
import com.schoolpay.model.Parent;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.ParentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

@Transactional
class GuardianLifecycleIT extends AbstractPostgresIT {
    @Autowired JdbcTemplate db;
    @Autowired ScheduledTasks tasks;
    @Autowired ParentRepository parents;
    @Autowired SchoolRepository schools;
    @Autowired StudentRepository students;

    private Parent guardian(String phone) {
        return parents.saveAndFlush(Parent.builder().phone(phone).name("Guardian")
                .pinHash("fixture").isActive(true).build());
    }

    @Test void reactivationAndPhoneReversionRequireNewVerification() {
        var parent=guardian("0911456123");
        var school=schools.save(School.builder().phone("0911456124").name("Lifecycle").subscriptionStatus("ACTIVE").build());
        var id=students.saveAndFlush(Student.builder().school(school).fullName("Student").grade("4")
                .parentName(parent.getName()).parentPhone(parent.getPhone()).parent(parent)
                .isActive(true).hasBus(false).build()).getId();
        sessionToken(parent.getPhone(),0L,"PARENT",parent.getId());
        db.update("update students set is_active=false where id=?",id);
        db.update("update students set is_active=true where id=?",id);
        assertNull(db.queryForObject("select parent_id from students where id=?",Long.class,id));
        assertEquals(Boolean.TRUE,db.queryForObject("""
                select is_revoked from refresh_tokens where user_id=? and user_role='PARENT'
                """,Boolean.class,parent.getId()));
        db.update("update students set parent_id=? where id=?",parent.getId(),id);
        assertEquals(parent.getId(),db.queryForObject("select parent_id from students where id=?",Long.class,id));
        db.update("update parents set phone='0911456125' where id=?",parent.getId());
        db.update("update parents set phone=? where id=?",parent.getPhone(),parent.getId());
        assertNull(db.queryForObject("select parent_id from students where id=?",Long.class,id));
    }

    @Test void cleanupPreservesValidGuardianRecovery() {
        var expired=guardian("0911456126");
        var current=guardian("0911456127");
        db.update("""
                insert into guardian_recovery(parent_id,code_digest,expires_at)
                values (?,'old',now()-interval '1 day'), (?,'valid',now()+interval '1 day')
                """,expired.getId(),current.getId());
        tasks.cleanupExpiredTokens();
        assertEquals(current.getId(),db.queryForObject("""
                select parent_id from guardian_recovery where parent_id in (?,?)
                """,Long.class,expired.getId(),current.getId()));
    }
}
