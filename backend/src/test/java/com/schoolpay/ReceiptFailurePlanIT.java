package com.schoolpay;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReceiptFailurePlanIT extends AbstractPostgresIT {
    @Autowired private JdbcTemplate db;

    @Test
    @Transactional
    void incidentAndSchoolScansUsePartialIndexOnSparseFailures() {
        // Clone the migrated indexes but omit foreign keys and all real data.
        db.execute("""
                create temporary table synthetic_notices
                (like receipt_notices including defaults including indexes) on commit drop
                """);
        db.update("""
                insert into synthetic_notices(payment_id,school_id,state)
                select i, 1 + (i-1)/1000,
                    case i % 1000 when 1 then 'FAILED' when 2 then 'UNCERTAIN' else 'ACCEPTED' end
                from generate_series(1,100000) i
                """);
        db.execute("analyze synthetic_notices");
        String failures = " from synthetic_notices where state in ('FAILED','UNCERTAIN')";
        assertIndexed("select count(*),max(updated_at)" + failures, 200);
        assertIndexed("select count(*)" + failures + " and school_id=42", 2);
    }

    private void assertIndexed(String sql, int expected) {
        assertEquals(expected, db.queryForObject(sql, (rs, row) -> rs.getInt(1)).intValue());
        String plan = String.join("\n", db.queryForList("explain (analyze, buffers) " + sql, String.class));
        assertTrue(plan.contains("Index") && !plan.contains("Seq Scan"), plan);
    }
}
