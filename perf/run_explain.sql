-- EXPLAIN (ANALYZE, BUFFERS) suite against 30,000 students x 360,000 payments

\echo '=== Q1: Dashboard monthly total (indexed on school_id, payment_year, status) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT COALESCE(SUM(p.amount), 0)
FROM payments p
WHERE p.school_id = (SELECT id FROM schools WHERE name = 'Perf Academy 1' LIMIT 1)
  AND p.payment_month = 11
  AND p.payment_year = 2026
  AND p.status = 'PAID';

\echo '=== Q2: Dashboard recent 5 paid payments (indexed on school_id, paid_at DESC) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.amount, p.payment_method, p.paid_at, s.full_name, ft.name
FROM payments p
LEFT JOIN students s ON s.id = p.student_id
LEFT JOIN fee_types ft ON ft.id = p.fee_type_id
WHERE p.school_id = (SELECT id FROM schools WHERE name = 'Perf Academy 1' LIMIT 1)
  AND p.status = 'PAID'
ORDER BY p.paid_at DESC
LIMIT 5;

\echo '=== Q3: Dashboard 6-month trend aggregation ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.payment_month, COUNT(p.id), COALESCE(SUM(p.amount), 0), COUNT(DISTINCT p.student_id)
FROM payments p
WHERE p.school_id = (SELECT id FROM schools WHERE name = 'Perf Academy 1' LIMIT 1)
  AND p.payment_year = 2026
  AND p.status = 'PAID'
GROUP BY p.payment_month
ORDER BY p.payment_month;

\echo '=== Q4: Parent dashboard student lookup (indexed on parent_id, is_active) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT s.id, s.full_name, s.school_id, sc.name
FROM students s
JOIN schools sc ON sc.id = s.school_id
WHERE s.parent_id = (SELECT id FROM parents WHERE phone = '+251990000001' LIMIT 1)
  AND s.is_active = true;

\echo '=== Q5: Parent fee-status targeted payment lookup ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.amount, p.fee_type_id
FROM payments p
WHERE p.student_id = (SELECT id FROM students WHERE full_name = 'Perf Student 1' LIMIT 1)
  AND p.payment_month = 11
  AND p.payment_year = 2026
  AND p.status = 'PAID';

\echo '=== Q6: Pending payment expiry lookup (indexed on status, created_at) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.tx_ref, p.created_at
FROM payments p
WHERE p.status = 'PENDING'
  AND p.created_at < NOW() - INTERVAL '30 minutes';

\echo '=== Q7: Student search with ILIKE (check if pg_trgm / functional index helps) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT s.id, s.full_name, s.grade, s.parent_name
FROM students s
WHERE s.school_id = (SELECT id FROM schools WHERE name = 'Perf Academy 1' LIMIT 1)
  AND s.is_active = true
  AND (LOWER(s.full_name) LIKE '%student 50%' OR LOWER(s.grade) LIKE '%student 50%' OR LOWER(s.parent_name) LIKE '%student 50%')
LIMIT 20;
