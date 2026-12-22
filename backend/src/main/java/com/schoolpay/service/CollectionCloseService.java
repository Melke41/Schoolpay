package com.schoolpay.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.CollectionClose.*;
import com.schoolpay.exception.ConflictException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.model.AuditLog;
import com.schoolpay.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.*;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional
public class CollectionCloseService {
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final AuditLogRepository audit;

    private static final String ENTRIES = """
            select c.id,c.business_day,c.revision,c.prepared_by,c.prepared_at,c.due_on,c.reason,c.issue_count,
                   a.approved_by,a.approved_at
            from collection_closes c left join collection_approvals a
              on a.school_id=c.school_id and a.close_id=c.id
            where c.school_id=?
            """;

    private static final RowMapper<Entry> ENTRY = (rs, n) -> {
        var approved = rs.getTimestamp("approved_at");
        return new Entry(rs.getLong("id"), rs.getObject("business_day", LocalDate.class),
                rs.getInt("revision"), rs.getLong("prepared_by"), rs.getTimestamp("prepared_at").toInstant(),
                rs.getObject("due_on", LocalDate.class), rs.getString("reason"), rs.getInt("issue_count"),
                rs.getObject("approved_by", Long.class), approved == null ? null : approved.toInstant());
    };

    private void authorize(long school, long actor, boolean write) {
        Boolean allowed = db.queryForObject("""
                select exists(select 1 from admins where school_id=? and id=? and is_active and role='SCHOOL_ADMIN')
                """, Boolean.class, school, actor);
        if (!Boolean.TRUE.equals(allowed)) throw new TenantAccessException("Active school administrator required.");
        db.queryForObject("select set_config('app.current_school_id', ?, true)", String.class, Long.toString(school));
        // Serialize revisions, approval and the deposit reference check per school.
        if (write) db.queryForObject("select id from schools where id=? for update", Long.class, school);
    }

    public List<Entry> queue(long school, long actor) {
        authorize(school, actor, false);
        return db.query(ENTRIES + """
                and a.close_id is null and not exists (select 1 from collection_closes newer
                where newer.school_id=c.school_id and newer.business_day=c.business_day and newer.revision>c.revision)
                order by c.due_on,c.business_day
                """, ENTRY, school);
    }

    private List<Receipt> receipts(long school, LocalDate day) {
        if (day.isAfter(DueDateCalculator.getTodayInAddis()) || day.getYear() < 1900)
            throw new IllegalArgumentException("Choose a past or current date in Addis Ababa.");
        var start = day.atStartOfDay(ZoneId.of("Africa/Addis_Ababa"));
        var storage = ZoneId.systemDefault();
        return db.query("""
                select p.id,p.student_id,p.charge_id,p.applied_to_charge and exists (
                       select 1 from student_charges sc where sc.id=p.charge_id and sc.school_id=p.school_id
                       and sc.student_id=p.student_id and sc.fee_type_id=p.fee_type_id
                       and sc.month=p.payment_month and sc.year=p.payment_year
                       and sc.amount_paid=(select sum(q.amount) from payments q
                         where q.school_id=p.school_id and q.charge_id=sc.id and q.status='PAID')
                       ),payment_method,tx_ref,currency,amount,
                       coalesce(gross_amount,amount),coalesce(platform_fee_amount,0)
                from payments p where school_id=? and status='PAID' and paid_at>=? and paid_at<? order by id
                """, (rs, n) -> new Receipt(rs.getLong(1),rs.getLong(2),rs.getObject(3,Long.class),
                rs.getBoolean(4),rs.getString(5),rs.getString(6),rs.getString(7),rs.getBigDecimal(8),
                rs.getBigDecimal(9),rs.getBigDecimal(10)), school, start.withZoneSameInstant(storage).toLocalDateTime(),
                start.plusDays(1).withZoneSameInstant(storage).toLocalDateTime());
    }

    private String json(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Cannot record the close.",e); }
    }

    private String token(long school, LocalDate day, List<Receipt> rows) {
        try {
            var bytes = (school + "/" + day + "/" + json(rows)).getBytes(StandardCharsets.UTF_8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    private Archive archive(long school, Entry entry) {
        return db.queryForObject("select snapshot,evidence,comparison from collection_closes where school_id=? and id=?",
                (rs,n) -> {
                    try {
                        var rows = Arrays.asList(mapper.readValue(rs.getString(1), Receipt[].class));
                        var evidence = mapper.readValue(rs.getString(2), Evidence.class);
                        return new Archive(entry, rows, evidence, mapper.readValue(rs.getString(3), Result.class));
                    } catch (JsonProcessingException e) { throw new IllegalStateException("Cannot read the close.",e); }
                }, school, entry.id());
    }

    public View view(long school, long actor, LocalDate day, Integer revision) {
        authorize(school, actor, false);
        var history = db.query(ENTRIES + " and c.business_day=? order by c.revision desc", ENTRY, school, day);
        Entry selected = revision == null ? (history.isEmpty() ? null : history.get(0)) :
                history.stream().filter(e -> e.revision() == revision).findFirst()
                        .orElseThrow(() -> new IllegalArgumentException("Unknown revision."));
        var saved = selected == null ? null : archive(school, selected);
        var rows = receipts(school, day);
        return new View(token(school, day, rows), actor, rows, history, saved,
                saved != null && !saved.receipts().equals(rows),
                db.query("""
                        select state,count(*) from receipt_notices where school_id=?
                        and state in ('RETRY','UNCERTAIN','FAILED','QUEUED','SENDING','SKIPPED')
                        group by state order by state
                        """,(rs,n) -> new Notices(rs.getString(1),rs.getLong(2)),school));
    }

    private void record(long school, long actor, long id, String action, LocalDate day) {
        audit.save(AuditLog.builder().schoolId(school).actorId(actor).actorRole("SCHOOL_ADMIN")
                .resourceType("COLLECTION_CLOSE").resourceId(id).action(action)
                .description("Collections for " + day).build());
    }

    public Result preview(long school, long actor, LocalDate day, String snapshot, Evidence data) {
        authorize(school, actor, false);
        var rows = receipts(school, day);
        if (!token(school, day, rows).equals(snapshot))
            throw new ConflictException("Collections changed. Reload and check again.");
        return CollectionMatcher.compare(rows, data);
    }

    public View submit(long school, long actor, LocalDate day, Request request) {
        authorize(school, actor, true);
        var current = view(school, actor, day, null);
        int revision = current.saved() == null ? 0 : current.saved().entry().revision();
        if (revision != request.revision() || !current.snapshot().equals(request.snapshot()))
            throw new ConflictException("Collections or revision changed. Reload and check again.");
        if (request.reason().strip().length() < 3 || request.dueOn().isBefore(DueDateCalculator.getTodayInAddis()))
            throw new IllegalArgumentException("Enter a reason and a review date from today onwards.");
        var data = request.evidence();
        if (current.receipts().isEmpty() && data.statements().isEmpty() && data.deposits().isEmpty()
                && data.counted().signum() == 0 && revision == 0)
            throw new IllegalArgumentException("No collections or evidence for this date.");
        var result = CollectionMatcher.compare(current.receipts(), data);
        for (var deposit : data.deposits()) {
            var ref = deposit.bankReference().toUpperCase(Locale.ROOT);
            db.update("""
                    insert into collection_deposits(school_id,bank_reference,business_day)
                    values(?,?,?) on conflict do nothing
                    """, school, ref, day);
            var original = db.queryForObject("""
                    select business_day from collection_deposits where school_id=? and bank_reference=?
                    """, LocalDate.class, school, ref);
            if (!day.equals(original)) throw new ConflictException("Bank reference already used on another day.");
        }
        var id = db.queryForObject("""
                insert into collection_closes(school_id,business_day,revision,prepared_by,due_on,reason,snapshot,evidence,comparison,issue_count)
                values(?,?,?,?,?,?,?,?,?,?) returning id
                """, Long.class, school, day, revision+1, actor, request.dueOn(), request.reason().strip(),
                json(current.receipts()), json(data), json(result), result.issues().size());
        record(school,actor,id,"CLOSE_SUBMITTED",day);
        return view(school,actor,day,null);
    }

    public View approve(long school, long actor, LocalDate day, long id) {
        authorize(school, actor, true);
        var current = view(school,actor,day,null);
        var saved = current.saved();
        if (saved == null || saved.entry().id() != id || saved.entry().approvedBy() != null || current.changed())
            throw new ConflictException("Reload the latest close. Changed collections require a new revision.");
        if (saved.entry().preparedBy() == actor)
            throw new ConflictException("A different school administrator must approve this close.");
        if (saved.entry().issueCount() != 0 || !saved.result().issues().isEmpty())
            throw new ConflictException("Resolve all differences in a new revision before approval.");
        db.update("insert into collection_approvals(school_id,close_id,approved_by) values(?,?,?)",school,id,actor);
        record(school,actor,id,"CLOSE_APPROVED",day);
        return view(school,actor,day,null);
    }
}
