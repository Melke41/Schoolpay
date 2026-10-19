package com.schoolpay.util;

import java.util.HashMap;
import java.util.Map;

public class AuditDiff {

    /**
     * Build a slim diff map showing only 
     * what changed between before and after.
     * 
     * Usage:
     * Map<String, Object> before = 
     *     AuditDiff.before("isActive", true);
     * Map<String, Object> after = 
     *     AuditDiff.after("isActive", false);
     * 
     * auditLogService.log(..., before, after, ...);
     */
    public static Map<String, Object> of(
            String field, Object value) {
        Map<String, Object> map = new HashMap<>();
        map.put(field, value);
        return map;
    }

    public static Map<String, Object> of(
            String field1, Object value1,
            String field2, Object value2) {
        Map<String, Object> map = new HashMap<>();
        map.put(field1, value1);
        map.put(field2, value2);
        return map;
    }

    public static Map<String, Object> of(
            String field1, Object value1,
            String field2, Object value2,
            String field3, Object value3) {
        Map<String, Object> map = new HashMap<>();
        map.put(field1, value1);
        map.put(field2, value2);
        map.put(field3, value3);
        return map;
    }

    /**
     * Alias for clarity in audit calls
     */
    public static Map<String, Object> before(
            String field, Object value) {
        return of(field, value);
    }

    public static Map<String, Object> before(
            String field1, Object value1,
            String field2, Object value2) {
        return of(field1, value1, field2, value2);
    }

    public static Map<String, Object> before(
            String field1, Object value1,
            String field2, Object value2,
            String field3, Object value3) {
        return of(field1, value1, field2, value2, field3, value3);
    }

    public static Map<String, Object> after(
            String field, Object value) {
        return of(field, value);
    }

    public static Map<String, Object> after(
            String field1, Object value1,
            String field2, Object value2) {
        return of(field1, value1, field2, value2);
    }

    public static Map<String, Object> after(
            String field1, Object value1,
            String field2, Object value2,
            String field3, Object value3) {
        return of(field1, value1, field2, value2, field3, value3);
    }

    /**
     * For single field changes — most common case
     * Creates both before and after in one call
     */
    public static Object[] fieldChange(
            String field,
            Object oldValue,
            Object newValue) {
        return new Object[]{
            of(field, oldValue),
            of(field, newValue)
        };
    }
}
