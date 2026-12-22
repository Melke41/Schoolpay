package com.schoolpay.service;

import com.schoolpay.model.Payment;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ReceiptNoticeStore {
    private final JdbcTemplate db;

    private void scope(long school) {
        db.queryForObject("select set_config('app.current_school_id', ?, true)",String.class,Long.toString(school));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void enqueue(Payment payment) {
        long school = payment.getSchool().getId();
        scope(school);
        db.update("""
                insert into receipt_notices(payment_id, school_id, guardian_id)
                select ?, school_id, parent_id from students where school_id=? and id=?
                on conflict (payment_id) do nothing
                """, payment.getId(), school, payment.getStudent().getId());
    }

    // Holds no student, amount or statement information. Never log the destination.
    public record Job(long payment, int attempt, String phone, String language) {
        @Override public String toString() { return "Receipt notice attempt " + attempt; }
    }

    @Transactional
    public List<Job> claim(long school) {
        scope(school);
        db.update("""
                update receipt_notices set state='UNCERTAIN', updated_at=now()
                where school_id=? and state='SENDING' and updated_at < now() - interval '5 minutes'
                """, school);
        return db.query("""
                with chosen as (
                  select payment_id from receipt_notices
                  where school_id=? and state in ('QUEUED','RETRY') and next_attempt<=now() and attempts<3
                  order by next_attempt,payment_id limit 1 for update skip locked
                ), claimed as (
                  update receipt_notices n set state='SENDING',attempts=attempts+1,updated_at=now()
                  from chosen where n.school_id=? and n.payment_id=chosen.payment_id
                  returning n.payment_id,n.attempts,n.school_id,n.guardian_id
                )
                select n.payment_id,n.attempts,
                  case when p.status='PAID' and s.is_active and g.is_active and g.phone=s.parent_phone
                    and not exists (select 1 from notification_preferences pref where pref.parent_id=g.id
                      and pref.sms_payment_confirmation is not true) then g.phone end,
                  g.preferred_language
                from claimed n
                left join payments p on p.id=n.payment_id and p.school_id=n.school_id
                left join students s on s.id=p.student_id and s.school_id=n.school_id
                left join parents g on g.id=n.guardian_id and g.id=s.parent_id
                """, (rs,n) -> new Job(rs.getLong(1),rs.getInt(2),rs.getString(3),rs.getString(4)),school,school);
    }

    @Transactional
    public void finish(long school, Job job, NotificationService.Dispatch outcome) {
        scope(school);
        String state = job.phone() == null || job.phone().isBlank() ? "SKIPPED" : switch (outcome) {
            case REJECTED -> job.attempt() < 3 ? "RETRY" : "FAILED";
            case ACCEPTED, SANDBOX, UNCERTAIN -> outcome.name();
        };
        db.update("""
                update receipt_notices set state=?, updated_at=now(),
                  next_attempt=now()+case when attempts=1 then interval '1 minute' else interval '5 minutes' end
                where school_id=? and payment_id=? and state='SENDING' and attempts=?
                """, state, school, job.payment(), job.attempt());
    }
}
