-- Realistic SchoolPay scale seeder:
--   30 schools x 1,000 students = 30,000 students
--   15,000 parents (2 students/parent)
--   12 months of payments = 360,000 payments
--   + 200 PENDING payments for expiry/reconciliation EXPLAIN plans
-- Safe to run on a dedicated perf database (idempotent via perf-prefixed phones/refs).

BEGIN;

-- 1. 30 Schools
INSERT INTO schools (name, subscription_status, created_at, updated_at)
SELECT
    'Perf Academy ' || gs,
    'ACTIVE',
    NOW(),
    NOW()
FROM generate_series(1, 30) AS gs
ON CONFLICT DO NOTHING;

-- 2. Fee types (Tuition + Bus) for each Perf Academy
INSERT INTO fee_types (school_id, name, amount, type, academic_year, is_active, created_at, updated_at)
SELECT s.id, 'Monthly Tuition', 1500.00, 'TUITION', '2026', true, NOW(), NOW()
FROM schools s
WHERE s.name LIKE 'Perf Academy %'
  AND NOT EXISTS (SELECT 1 FROM fee_types ft WHERE ft.school_id = s.id AND ft.type = 'TUITION');

INSERT INTO fee_types (school_id, name, amount, type, academic_year, is_active, created_at, updated_at)
SELECT s.id, 'School Bus', 500.00, 'BUS', '2026', true, NOW(), NOW()
FROM schools s
WHERE s.name LIKE 'Perf Academy %'
  AND NOT EXISTS (SELECT 1 FROM fee_types ft WHERE ft.school_id = s.id AND ft.type = 'BUS');

-- 3. 15,000 Parents
INSERT INTO parents (name, phone, pin_hash, is_active, created_at, updated_at)
SELECT
    'Perf Parent ' || gs,
    '+25199' || LPAD(gs::text, 7, '0'),
    '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiH1w1tP9K8yF9L3uD2kP2oQ1Z2X3Y4',
    true,
    NOW(),
    NOW()
FROM generate_series(1, 15000) AS gs
ON CONFLICT (phone) DO NOTHING;

-- 4. 30,000 Students (1,000 per school across 30 Perf Academies)
WITH perf_schools AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS s_idx
    FROM schools
    WHERE name LIKE 'Perf Academy %'
    LIMIT 30
),
perf_parents AS (
    SELECT id, phone, ROW_NUMBER() OVER (ORDER BY id) AS p_idx
    FROM parents
    WHERE phone LIKE '+25199%'
    LIMIT 15000
)
INSERT INTO students (school_id, full_name, grade, parent_name, parent_phone, has_bus, is_active, parent_id, created_at, updated_at)
SELECT
    ps.id,
    'Perf Student ' || gs,
    'Grade ' || ((gs % 12) + 1),
    'Perf Parent ' || (((gs - 1) % 15000) + 1),
    pp.phone,
    (gs % 3 = 0),
    true,
    pp.id,
    NOW(),
    NOW()
FROM generate_series(1, 30000) AS gs
JOIN perf_schools ps ON ps.s_idx = (((gs - 1) / 1000) + 1)
JOIN perf_parents pp ON pp.p_idx = (((gs - 1) % 15000) + 1)
WHERE NOT EXISTS (SELECT 1 FROM students st WHERE st.full_name = 'Perf Student ' || gs);

-- 5. 360,000 Payments (30,000 students x 12 months)
WITH perf_students AS (
    SELECT st.id AS student_id, st.school_id, ft.id AS fee_type_id
    FROM students st
    JOIN fee_types ft ON ft.school_id = st.school_id AND ft.type = 'TUITION'
    WHERE st.full_name LIKE 'Perf Student %'
)
INSERT INTO payments (
    student_id, fee_type_id, school_id, amount, gross_amount, status, payment_method,
    tx_ref, paid_at, payment_month, payment_year, created_at, updated_at
)
SELECT
    ps.student_id,
    ps.fee_type_id,
    ps.school_id,
    1500.00,
    1500.00,
    'PAID',
    CASE WHEN (m % 2 = 0) THEN 'CHAPA' ELSE 'CASH' END,
    'PERF-' || ps.student_id || '-' || m || '-2026',
    NOW() - ((12 - m) * INTERVAL '30 days'),
    m,
    2026,
    NOW() - ((12 - m) * INTERVAL '30 days'),
    NOW()
FROM perf_students ps
CROSS JOIN generate_series(1, 12) AS m
ON CONFLICT (tx_ref) DO NOTHING;

-- 6. 200 PENDING payments (100 stale > 30m, 100 recent) for expiry/reconciliation EXPLAIN
WITH sample_students AS (
    SELECT st.id AS student_id, st.school_id, ft.id AS fee_type_id, ROW_NUMBER() OVER (ORDER BY st.id) AS rn
    FROM students st
    JOIN fee_types ft ON ft.school_id = st.school_id AND ft.type = 'BUS'
    WHERE st.full_name LIKE 'Perf Student %'
    LIMIT 200
)
INSERT INTO payments (
    student_id, fee_type_id, school_id, amount, gross_amount, status, payment_method,
    tx_ref, payment_month, payment_year, created_at, updated_at
)
SELECT
    ss.student_id,
    ss.fee_type_id,
    ss.school_id,
    500.00,
    500.00,
    'PENDING',
    'CHAPA',
    'PERF-PEND-' || ss.rn,
    11,
    2026,
    CASE WHEN ss.rn <= 100 THEN NOW() - INTERVAL '2 hours' ELSE NOW() - INTERVAL '5 minutes' END,
    NOW()
FROM sample_students ss
ON CONFLICT (tx_ref) DO NOTHING;

COMMIT;

ANALYZE schools;
ANALYZE fee_types;
ANALYZE parents;
ANALYZE students;
ANALYZE payments;
