package com.schoolpay.controller;

import com.schoolpay.exception.ConflictException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.monitoring.IncidentMonitor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/security/incidents")
@RequiredArgsConstructor
public class IncidentController {
    private final IncidentMonitor monitor;
    private final JdbcTemplate db;
    private final HttpServletRequest request;

    private long operator() {
        if (!"SUPER_ADMIN".equals(request.getAttribute("schoolpay.role")))
            throw new TenantAccessException("Platform administrator access required.");
        return (Long)request.getAttribute("schoolpay.id");
    }

    @GetMapping
    public List<Map<String,Object>> list() {
        operator();
        return db.queryForList("""
            select id,signal,severity,affected,opened_at,last_seen,resolved_at,resolved_by,case_reference
            from operations_incidents order by (resolved_at is null) desc,severity,last_seen desc limit 50
            """);
    }

    @PostMapping("/scan")
    public void scan() {
        operator();
        monitor.scan();
    }

    public record Resolution(@NotNull @Pattern(regexp="[A-Za-z0-9_./-]{4,64}") String reference) {}

    @PostMapping("/{id}/resolve")
    @Transactional
    public void resolve(@PathVariable long id,@Valid @RequestBody Resolution resolution) {
        long actor=operator();
        monitor.lock();
        if (db.update("""
                update operations_incidents set resolved_by=?,resolved_at=clock_timestamp(),case_reference=?
                where id=? and resolved_at is null
                """,actor,resolution.reference(),id)!=1)
            throw new ConflictException("Incident is missing or already resolved.");
    }
}
