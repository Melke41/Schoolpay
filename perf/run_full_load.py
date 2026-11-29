#!/usr/bin/env python3
"""
SchoolPay Full Load & Breaking-Point Benchmark Suite (zero external dependencies).

Covers all 7 core workflows:
  1. login          (POST /api/auth/parent-login, POST /api/auth/login)
  2. dashboard      (GET /api/parent/dashboard, GET /api/admin/dashboard/stats)
  3. fee-listing    (GET /api/parent/students/{id}/fee-status, GET /api/admin/fees)
  4. pay-init       (POST /api/payments/initiate — Chapa sandbox mocked)
  5. webhook-burst  (POST /api/payments/webhook/chapa)
  6. csv-import     (POST /api/admin/students/import)
  7. report-gen     (GET /api/admin/reports/monthly)
  8. mixed-all      (weighted mix of 1..7)
  9. breaking-point (steps concurrency 10 -> 25 -> 50 -> 100 -> 200 -> 400 -> 600)
"""

import argparse
import http.client
import json
import math
import os
import random
import threading
import time
import urllib.parse
import uuid
from collections import defaultdict


def percentile(sorted_vals, pct):
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * (pct / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_vals[int(k)]
    return sorted_vals[f] * (c - k) + sorted_vals[c] * (k - f)


def parse_base_url(base_url):
    u = urllib.parse.urlparse(base_url)
    return u.scheme == "https", u.hostname, u.port or (443 if u.scheme == "https" else 80), u.path.rstrip("/")


def make_conn(is_https, host, port, timeout=15.0):
    if is_https:
        return http.client.HTTPSConnection(host, port, timeout=timeout)
    return http.client.HTTPConnection(host, port, timeout=timeout)


def raw_request(conn, method, path, headers=None, body=None):
    t0 = time.perf_counter()
    try:
        conn.request(method, path, body=body, headers=headers or {})
        resp = conn.getresponse()
        data = resp.read()
        dt_ms = (time.perf_counter() - t0) * 1000.0
        return resp.status, dt_ms, data
    except Exception:
        dt_ms = (time.perf_counter() - t0) * 1000.0
        raise RuntimeError(f"{dt_ms:.2f}")


def login_parent(is_https, host, port, prefix, phone, pin, ip="10.210.0.1"):
    conn = make_conn(is_https, host, port)
    try:
        status, _, data = raw_request(
            conn,
            "POST",
            f"{prefix}/api/auth/parent-login",
            {"Content-Type": "application/json", "X-Forwarded-For": ip},
            json.dumps({"phone": phone, "pin": pin}).encode(),
        )
        if status == 200:
            j = json.loads(data.decode())
            d = j.get("data") or {}
            return d.get("token") or d.get("accessToken")
    finally:
        conn.close()
    return None


def login_admin(is_https, host, port, prefix, phone, password, ip="10.210.0.2"):
    conn = make_conn(is_https, host, port)
    try:
        status, _, data = raw_request(
            conn,
            "POST",
            f"{prefix}/api/auth/login",
            {"Content-Type": "application/json", "X-Forwarded-For": ip},
            json.dumps({"phone": phone, "password": password}).encode(),
        )
        if status == 200:
            j = json.loads(data.decode())
            d = j.get("data") or {}
            return d.get("token") or d.get("accessToken")
    finally:
        conn.close()
    return None


def discover_ids(is_https, host, port, prefix, parent_token, admin_token):
    student_id = None
    fee_type_id = None
    if parent_token:
        conn = make_conn(is_https, host, port)
        try:
            st, _, data = raw_request(conn, "GET", f"{prefix}/api/parent/dashboard", {"Authorization": f"Bearer {parent_token}"})
            if st == 200:
                students = (json.loads(data.decode()).get("data") or {}).get("students") or []
                if students:
                    student_id = students[0].get("studentId")
        finally:
            conn.close()
    if admin_token:
        conn = make_conn(is_https, host, port)
        try:
            st, _, data = raw_request(conn, "GET", f"{prefix}/api/admin/fees", {"Authorization": f"Bearer {admin_token}"})
            if st == 200:
                fees = json.loads(data.decode()).get("data") or []
                if fees:
                    fee_type_id = fees[0].get("id")
        finally:
            conn.close()
    return student_id, fee_type_id


def build_multipart_csv(csv_bytes, filename="perf_import.csv"):
    boundary = f"----SchoolPayPerf{uuid.uuid4().hex}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: text/csv\r\n\r\n"
    ).encode() + csv_bytes + f"\r\n--{boundary}--\r\n".encode()
    return boundary, body


def run_stage(args, mode, concurrency, duration, ctx):
    is_https, host, port, prefix = parse_base_url(args.base_url)
    stop_at = time.perf_counter() + duration
    lock = threading.Lock()
    stats = defaultdict(lambda: {"lat": [], "2xx": 0, "429": 0, "4xx": 0, "5xx": 0, "err": 0})

    sample_csv = (
        "full_name,grade,parent_name,parent_phone,has_bus\n"
        "Load Test Student A,Grade 5,Load Parent A,0911998801,false\n"
        "Load Test Student B,Grade 6,Load Parent B,0911998802,true\n"
    ).encode()

    def record(ep, status, dt_ms):
        with lock:
            s = stats[ep]
            s["lat"].append(dt_ms)
            if 200 <= status < 300:
                s["2xx"] += 1
            elif status == 429:
                s["429"] += 1
            elif 400 <= status < 500:
                s["4xx"] += 1
            elif status >= 500:
                s["5xx"] += 1

    def record_err(ep, dt_ms):
        with lock:
            stats[ep]["lat"].append(dt_ms)
            stats[ep]["err"] += 1

    def pick_op(wid, seq):
        r = random.random()
        if mode == "login":
            return "login_parent" if seq % 2 == 0 else "login_admin"
        if mode == "dashboard":
            return "parent_dashboard" if seq % 2 == 0 else "admin_dashboard"
        if mode == "fee-listing":
            return "parent_fees" if seq % 2 == 0 else "admin_fees"
        if mode == "pay-init":
            return "initiate_chapa"
        if mode == "webhook-burst":
            return "webhook_chapa"
        if mode == "csv-import":
            return "csv_import"
        if mode == "report-gen":
            return "report_monthly"
        # mixed-all (realistic deadline mix)
        if r < 0.10:
            return "login_parent"
        if r < 0.40:
            return "parent_dashboard"
        if r < 0.60:
            return "parent_fees"
        if r < 0.85:
            return "initiate_chapa"
        if not args.skip_webhook and r < 0.92:
            return "webhook_chapa"
        if r < 0.96:
            return "admin_dashboard"
        if r < 0.985:
            return "report_monthly"
        return "csv_import"

    def worker(wid):
        conn = make_conn(is_https, host, port)
        ip = f"10.220.{(wid // 250) % 250 + 1}.{wid % 250 + 1}"
        seq = 0
        while time.perf_counter() < stop_at:
            seq += 1
            op = pick_op(wid, seq)
            ep_label = op
            method = "GET"
            path = f"{prefix}/api/health"
            headers = {"X-Forwarded-For": ip, "Accept": "application/json"}
            body = None

            if op == "login_parent":
                ep_label = "POST /api/auth/parent-login"
                method = "POST"
                path = f"{prefix}/api/auth/parent-login"
                headers["Content-Type"] = "application/json"
                body = json.dumps({"phone": ctx["parent_phone"], "pin": ctx["parent_pin"]}).encode()
            elif op == "login_admin":
                ep_label = "POST /api/auth/login"
                method = "POST"
                path = f"{prefix}/api/auth/login"
                headers["Content-Type"] = "application/json"
                body = json.dumps({"phone": ctx["admin_phone"], "password": ctx["admin_password"]}).encode()
            elif op == "parent_dashboard":
                ep_label = "GET /api/parent/dashboard"
                path = f"{prefix}/api/parent/dashboard"
                headers["Authorization"] = f"Bearer {ctx['parent_token']}"
            elif op == "admin_dashboard":
                ep_label = "GET /api/admin/dashboard/stats"
                path = f"{prefix}/api/admin/dashboard/stats"
                headers["Authorization"] = f"Bearer {ctx['admin_token']}"
            elif op == "parent_fees":
                ep_label = "GET /api/parent/students/{id}/fee-status"
                path = f"{prefix}/api/parent/students/{ctx['student_id']}/fee-status"
                headers["Authorization"] = f"Bearer {ctx['parent_token']}"
            elif op == "admin_fees":
                ep_label = "GET /api/admin/fees"
                path = f"{prefix}/api/admin/fees"
                headers["Authorization"] = f"Bearer {ctx['admin_token']}"
            elif op == "initiate_chapa":
                ep_label = "POST /api/payments/initiate"
                method = "POST"
                path = f"{prefix}/api/payments/initiate"
                headers["Authorization"] = f"Bearer {ctx['parent_token']}"
                headers["Content-Type"] = "application/json"
                body = json.dumps({
                    "studentId": ctx["student_id"],
                    "feeTypeId": ctx["fee_type_id"],
                    "month": 11,
                    "year": 2026,
                    "paymentMethod": "CHAPA",
                    "amount": 1500.00,
                }).encode()
            elif op == "webhook_chapa":
                ep_label = "POST /api/payments/webhook/chapa"
                method = "POST"
                path = f"{prefix}/api/payments/webhook/chapa"
                headers["Content-Type"] = "application/json"
                tx_ref = f"PERF-BURST-{wid}-{seq}"
                body = json.dumps({
                    "event": "charge.success",
                    "tx_ref": tx_ref,
                    "reference": f"CHAPA-{wid}-{seq}",
                    "status": "success",
                    "amount": "1537.50",
                    "currency": "ETB",
                }).encode()
            elif op == "csv_import":
                ep_label = "POST /api/admin/students/import"
                method = "POST"
                path = f"{prefix}/api/admin/students/import"
                headers["Authorization"] = f"Bearer {ctx['admin_token']}"
                boundary, body = build_multipart_csv(sample_csv)
                headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
            elif op == "report_monthly":
                ep_label = "GET /api/admin/reports/monthly"
                path = f"{prefix}/api/admin/reports/monthly?month=11&year=2026"
                headers["Authorization"] = f"Bearer {ctx['admin_token']}"

            try:
                status, dt_ms, _ = raw_request(conn, method, path, headers, body)
                record(ep_label, status, dt_ms)
            except RuntimeError as e:
                record_err(ep_label, float(str(e)))
                try:
                    conn.close()
                except Exception:
                    pass
                conn = make_conn(is_https, host, port)
        try:
            conn.close()
        except Exception:
            pass

    t_start = time.perf_counter()
    threads = [threading.Thread(target=worker, args=(i,), daemon=True) for i in range(concurrency)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    elapsed = max(0.001, time.perf_counter() - t_start)

    all_lat = []
    tot_req = tot_2xx = tot_429 = tot_4xx = tot_5xx = tot_err = 0
    rows = []
    for ep, s in sorted(stats.items()):
        lats = sorted(s["lat"])
        all_lat.extend(lats)
        n = len(lats)
        errs = s["429"] + s["4xx"] + s["5xx"] + s["err"]
        tot_req += n
        tot_2xx += s["2xx"]
        tot_429 += s["429"]
        tot_4xx += s["4xx"]
        tot_5xx += s["5xx"]
        tot_err += s["err"]
        rows.append({
            "endpoint": ep,
            "reqs": n,
            "rps": round(n / elapsed, 2),
            "ok": s["2xx"],
            "429": s["429"],
            "4xx": s["4xx"],
            "5xx": s["5xx"],
            "net_err": s["err"],
            "err_pct": round((errs / n * 100.0) if n else 0.0, 2),
            "p50": round(percentile(lats, 50), 2),
            "p95": round(percentile(lats, 95), 2),
            "p99": round(percentile(lats, 99), 2),
            "max": round(lats[-1] if lats else 0.0, 2),
        })

    all_lat.sort()
    total_errs = tot_429 + tot_4xx + tot_5xx + tot_err
    summary = {
        "mode": mode,
        "concurrency": concurrency,
        "duration_s": round(elapsed, 2),
        "total_reqs": tot_req,
        "rps": round(tot_req / elapsed, 2),
        "2xx": tot_2xx,
        "429": tot_429,
        "4xx": tot_4xx,
        "5xx": tot_5xx,
        "net_err": tot_err,
        "err_pct": round((total_errs / tot_req * 100.0) if tot_req else 0.0, 2),
        "p50": round(percentile(all_lat, 50), 2),
        "p95": round(percentile(all_lat, 95), 2),
        "p99": round(percentile(all_lat, 99), 2),
        "max": round(all_lat[-1] if all_lat else 0.0, 2),
        "endpoints": rows,
    }
    return summary


def print_summary(s):
    print(
        f"\n=== [{s['mode']}] concurrency={s['concurrency']} duration={s['duration_s']}s ===\n"
        f"Total={s['total_reqs']} reqs | {s['rps']} req/s | 2xx={s['2xx']} 429={s['429']} 4xx={s['4xx']} 5xx={s['5xx']} NetErr={s['net_err']} | Err%={s['err_pct']}%\n"
        f"Latency (ms): p50={s['p50']} p95={s['p95']} p99={s['p99']} max={s['max']}"
    )
    print("| Endpoint | Reqs | req/s | 2xx | 429 | 5xx | Err% | p50 (ms) | p95 (ms) | p99 (ms) |")
    print("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in s["endpoints"]:
        print(
            f"| `{r['endpoint']}` | {r['reqs']} | {r['rps']} | {r['ok']} | {r['429']} | {r['5xx']} | {r['err_pct']}% | {r['p50']} | {r['p95']} | {r['p99']} |"
        )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--base-url", default="http://localhost:8080")
    p.add_argument("--mode", default="mixed-all", choices=[
        "login", "dashboard", "fee-listing", "pay-init", "webhook-burst",
        "csv-import", "report-gen", "mixed-all", "breaking-point"
    ])
    p.add_argument("--concurrency", type=int, default=20)
    p.add_argument("--duration", type=int, default=10)
    p.add_argument("--parent-phone", default=os.environ.get("PARENT_PHONE", "0911000001"))
    p.add_argument("--parent-pin", default=os.environ.get("PARENT_PIN", "1234"))
    p.add_argument("--admin-phone", default=os.environ.get("ADMIN_PHONE", "0911000000"))
    p.add_argument("--admin-password", default=os.environ.get("ADMIN_PASSWORD", "admin123"))
    p.add_argument("--skip-webhook", action="store_true")
    p.add_argument("--json-out", default="")
    args = p.parse_args()

    is_https, host, port, prefix = parse_base_url(args.base_url)
    parent_token = login_parent(is_https, host, port, prefix, args.parent_phone, args.parent_pin)
    admin_token = login_admin(is_https, host, port, prefix, args.admin_phone, args.admin_password)
    student_id, fee_type_id = discover_ids(is_https, host, port, prefix, parent_token, admin_token)

    ctx = {
        "parent_phone": args.parent_phone,
        "parent_pin": args.parent_pin,
        "admin_phone": args.admin_phone,
        "admin_password": args.admin_password,
        "parent_token": parent_token,
        "admin_token": admin_token,
        "student_id": student_id or 1,
        "fee_type_id": fee_type_id or 1,
    }
    print(f"Auth setup: parent_token={'OK' if parent_token else 'NONE'}, admin_token={'OK' if admin_token else 'NONE'}, student_id={ctx['student_id']}, fee_type_id={ctx['fee_type_id']}")

    results = []
    if args.mode == "breaking-point":
        for c in [10, 25, 50, 100, 200, 400, 600]:
            s = run_stage(args, "mixed-all", c, args.duration, ctx)
            print_summary(s)
            results.append(s)
            if s["err_pct"] >= 5.0 or s["p95"] >= 2000.0:
                print(f"\n>>> BREAKING POINT REACHED at concurrency={c} (err%={s['err_pct']}%, p95={s['p95']}ms) <<<")
                break
    else:
        s = run_stage(args, args.mode, args.concurrency, args.duration, ctx)
        print_summary(s)
        results.append(s)

    if args.json_out:
        with open(args.json_out, "w") as f:
            json.dump(results, f, indent=2)


if __name__ == "__main__":
    main()
