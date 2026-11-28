#!/usr/bin/env python3
"""
SchoolPay zero-dependency load & latency baseline runner.

Uses Python 3 standard library only (http.client, concurrent.futures, threading)
with per-worker keep-alive connections so it runs anywhere without pip installs.

Modes:
  - health         : GET /api/health
  - client-config  : GET /api/reference/client-config
  - public         : weighted mix of /api/health, /api/reference/client-config,
                     /api/reference/regions, /api/reference/calendar-info
  - auth-read      : authenticated parent & admin read endpoints (falls back to
                     public mix if credentials are omitted)
  - deadline-500   : monthly deadline parent checkout-read mix (intended for
                     --concurrency 500 against staging/local capacity tests)
"""

from __future__ import annotations

import argparse
import concurrent.futures
import dataclasses
import http.client
import json
import math
import os
import random
import ssl
import sys
import threading
import time
import urllib.parse
from typing import Dict, List, Optional, Tuple


@dataclasses.dataclass(frozen=True)
class EndpointSpec:
    name: str
    method: str
    path: str
    weight: int = 1
    role: str = "public"  # public | parent | admin
    body: Optional[dict] = None


@dataclasses.dataclass
class Sample:
    endpoint: str
    status: int  # 0 indicates socket/transport error
    latency_ms: float
    error: Optional[str] = None


class TokenBucket:
    """Thread-safe global RPS limiter (0 = unlimited)."""

    def __init__(self, rps: float) -> None:
        self.rps = rps
        self.capacity = max(1.0, min(rps, 50.0)) if rps > 0 else 0.0
        self.tokens = self.capacity
        self.last = time.monotonic()
        self.lock = threading.Lock()

    def acquire(self, stop_at: float) -> bool:
        if self.rps <= 0:
            return True
        while True:
            now = time.monotonic()
            if now >= stop_at:
                return False
            with self.lock:
                elapsed = now - self.last
                if elapsed > 0:
                    self.tokens = min(self.capacity, self.tokens + elapsed * self.rps)
                    self.last = now
                if self.tokens >= 1.0:
                    self.tokens -= 1.0
                    return True
                wait_s = (1.0 - self.tokens) / self.rps
            time.sleep(min(wait_s, max(0.0, stop_at - time.monotonic()), 0.02))


def build_connection(parsed: urllib.parse.ParseResult, timeout: float) -> http.client.HTTPConnection:
    host = parsed.hostname or "localhost"
    if parsed.scheme == "https":
        port = parsed.port or 443
        ctx = ssl.create_default_context()
        return http.client.HTTPSConnection(host, port, timeout=timeout, context=ctx)
    port = parsed.port or 80
    return http.client.HTTPConnection(host, port, timeout=timeout)


def login_token(
    parsed: urllib.parse.ParseResult,
    path: str,
    payload: dict,
    timeout: float,
    client_ip: str,
) -> Optional[str]:
    conn = build_connection(parsed, timeout)
    try:
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "X-Forwarded-For": client_ip,
        }
        conn.request("POST", path, body=json.dumps(payload), headers=headers)
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8", errors="replace")
        if resp.status != 200:
            print(f"[warn] Login to {path} returned HTTP {resp.status}: {raw[:200]}", file=sys.stderr)
            return None
        parsed_json = json.loads(raw)
        data = parsed_json.get("data") if isinstance(parsed_json, dict) else None
        if isinstance(data, dict):
            return data.get("token") or data.get("accessToken")
        return parsed_json.get("token") if isinstance(parsed_json, dict) else None
    except Exception as exc:
        print(f"[warn] Login to {path} failed: {exc}", file=sys.stderr)
        return None
    finally:
        conn.close()


def fetch_first_student_id(
    parsed: urllib.parse.ParseResult,
    token: str,
    timeout: float,
) -> Optional[int]:
    conn = build_connection(parsed, timeout)
    try:
        headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
        conn.request("GET", "/api/parent/dashboard", headers=headers)
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8", errors="replace")
        if resp.status != 200:
            return None
        doc = json.loads(raw)
        students = doc.get("data", {}).get("students", [])
        if students:
            return students[0].get("studentId")
        return None
    except Exception:
        return None
    finally:
        conn.close()


def percentile(sorted_vals: List[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    k = (len(sorted_vals) - 1) * (p / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_vals[int(k)]
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


def summarize(samples: List[Sample], duration_s: float) -> dict:
    total = len(samples)
    if total == 0:
        return {
            "requests": 0,
            "ok_2xx": 0,
            "rate_limited_429": 0,
            "other_4xx": 0,
            "err_5xx": 0,
            "network_err": 0,
            "error_pct": 0.0,
            "rps": 0.0,
            "min_ms": 0.0,
            "mean_ms": 0.0,
            "p50_ms": 0.0,
            "p95_ms": 0.0,
            "p99_ms": 0.0,
            "max_ms": 0.0,
        }

    ok_2xx = sum(1 for s in samples if 200 <= s.status < 300)
    rl_429 = sum(1 for s in samples if s.status == 429)
    other_4xx = sum(1 for s in samples if 400 <= s.status < 500 and s.status != 429)
    err_5xx = sum(1 for s in samples if 500 <= s.status < 600)
    net_err = sum(1 for s in samples if s.status == 0)
    errors = total - ok_2xx

    latencies = sorted(s.latency_ms for s in samples)
    return {
        "requests": total,
        "ok_2xx": ok_2xx,
        "rate_limited_429": rl_429,
        "other_4xx": other_4xx,
        "err_5xx": err_5xx,
        "network_err": net_err,
        "error_pct": round((errors / total) * 100.0, 2),
        "rps": round(total / max(duration_s, 0.001), 2),
        "min_ms": round(latencies[0], 2),
        "mean_ms": round(sum(latencies) / total, 2),
        "p50_ms": round(percentile(latencies, 50), 2),
        "p95_ms": round(percentile(latencies, 95), 2),
        "p99_ms": round(percentile(latencies, 99), 2),
        "max_ms": round(latencies[-1], 2),
    }


def build_endpoints(
    mode: str,
    base_prefix: str,
    parent_token: Optional[str],
    admin_token: Optional[str],
    student_id: Optional[int],
) -> List[EndpointSpec]:
    def p(subpath: str) -> str:
        prefix = base_prefix.rstrip("/")
        return f"{prefix}{subpath}" if prefix else subpath

    if mode == "health":
        return [EndpointSpec("GET /api/health", "GET", p("/api/health"), weight=1)]
    if mode == "client-config":
        return [EndpointSpec("GET /api/reference/client-config", "GET", p("/api/reference/client-config"), weight=1)]
    if mode == "public":
        return [
            EndpointSpec("GET /api/health", "GET", p("/api/health"), weight=3),
            EndpointSpec("GET /api/reference/client-config", "GET", p("/api/reference/client-config"), weight=3),
            EndpointSpec("GET /api/reference/regions", "GET", p("/api/reference/regions"), weight=2),
            EndpointSpec("GET /api/reference/calendar-info", "GET", p("/api/reference/calendar-info"), weight=2),
        ]

    specs: List[EndpointSpec] = [
        EndpointSpec("GET /api/health", "GET", p("/api/health"), weight=1),
        EndpointSpec("GET /api/reference/client-config", "GET", p("/api/reference/client-config"), weight=2),
    ]

    if parent_token:
        specs.extend([
            EndpointSpec("GET /api/parent/dashboard", "GET", p("/api/parent/dashboard"), weight=4, role="parent"),
            EndpointSpec("GET /api/parent/payments/history", "GET", p("/api/parent/payments/history?page=0&size=20"), weight=2, role="parent"),
            EndpointSpec("GET /api/parent/profile", "GET", p("/api/parent/profile"), weight=1, role="parent"),
        ])
        if student_id is not None:
            specs.append(
                EndpointSpec(
                    "GET /api/parent/students/{id}/fee-status",
                    "GET",
                    p(f"/api/parent/students/{student_id}/fee-status"),
                    weight=3,
                    role="parent",
                )
            )

    if mode == "auth-read" and admin_token:
        specs.extend([
            EndpointSpec("GET /api/admin/dashboard/stats", "GET", p("/api/admin/dashboard/stats"), weight=2, role="admin"),
            EndpointSpec("GET /api/admin/students", "GET", p("/api/admin/students?page=0&size=20"), weight=2, role="admin"),
            EndpointSpec("GET /api/admin/audit-logs", "GET", p("/api/admin/audit-logs?page=0&size=20"), weight=1, role="admin"),
        ])

    return specs


def worker_loop(
    worker_id: int,
    parsed: urllib.parse.ParseResult,
    weighted_specs: List[EndpointSpec],
    stop_at: float,
    bucket: TokenBucket,
    timeout: float,
    parent_token: Optional[str],
    admin_token: Optional[str],
    spread_ip: bool,
) -> List[Sample]:
    rng = random.Random(worker_id + 1337)
    conn = build_connection(parsed, timeout)
    results: List[Sample] = []

    try:
        while time.monotonic() < stop_at:
            if not bucket.acquire(stop_at):
                break
            spec = rng.choice(weighted_specs)
            headers = {"Accept": "application/json", "Connection": "keep-alive"}
            if spread_ip:
                octet3 = (worker_id // 250) % 250 + 1
                octet4 = (worker_id % 250) + 1
                headers["X-Forwarded-For"] = f"10.200.{octet3}.{octet4}"
            if spec.role == "parent" and parent_token:
                headers["Authorization"] = f"Bearer {parent_token}"
            elif spec.role == "admin" and admin_token:
                headers["Authorization"] = f"Bearer {admin_token}"

            t0 = time.perf_counter()
            status = 0
            err_msg = None
            try:
                body_str = json.dumps(spec.body) if spec.body is not None else None
                if body_str is not None:
                    headers["Content-Type"] = "application/json"
                conn.request(spec.method, spec.path, body=body_str, headers=headers)
                resp = conn.getresponse()
                resp.read()
                status = resp.status
            except (http.client.HTTPException, OSError, TimeoutError) as exc:
                err_msg = str(exc)
                try:
                    conn.close()
                except Exception:
                    pass
                conn = build_connection(parsed, timeout)
            dt_ms = (time.perf_counter() - t0) * 1000.0
            results.append(Sample(endpoint=spec.name, status=status, latency_ms=dt_ms, error=err_msg))
    finally:
        try:
            conn.close()
        except Exception:
            pass
    return results


def print_report(summary: dict, by_endpoint: Dict[str, dict], args: argparse.Namespace) -> None:
    print(f"\n=== SchoolPay Load Baseline ({args.mode}) ===")
    print(
        f"Target: {args.base_url} | Concurrency: {args.concurrency} | "
        f"Duration: {args.duration}s | Target RPS: {args.rps or 'unthrottled'}"
    )
    print(
        f"Total: {summary['requests']} reqs | {summary['rps']} req/s | "
        f"2xx: {summary['ok_2xx']} | 429: {summary['rate_limited_429']} | "
        f"4xx: {summary['other_4xx']} | 5xx: {summary['err_5xx']} | NetErr: {summary['network_err']} | "
        f"Error%: {summary['error_pct']}%"
    )
    print(
        f"Latency (ms): min={summary['min_ms']} mean={summary['mean_ms']} "
        f"p50={summary['p50_ms']} p95={summary['p95_ms']} p99={summary['p99_ms']} max={summary['max_ms']}"
    )
    print("\n| Endpoint | Reqs | req/s | 2xx | 429 | Err% | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |")
    print("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for name, st in by_endpoint.items():
        print(
            f"| `{name}` | {st['requests']} | {st['rps']} | {st['ok_2xx']} | "
            f"{st['rate_limited_429']} | {st['error_pct']}% | {st['p50_ms']} | "
            f"{st['p95_ms']} | {st['p99_ms']} | {st['max_ms']} |"
        )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="SchoolPay zero-dependency load baseline runner")
    parser.add_argument("--base-url", default=os.getenv("BASE_URL", "http://localhost:8080"))
    parser.add_argument(
        "--mode",
        choices=["health", "client-config", "public", "auth-read", "deadline-500"],
        default="public",
    )
    parser.add_argument("--concurrency", type=int, default=25)
    parser.add_argument("--duration", type=float, default=10.0)
    parser.add_argument("--rps", type=float, default=0.0, help="Global RPS cap (0 = unthrottled)")
    parser.add_argument("--timeout", type=float, default=5.0)
    parser.add_argument("--warmup", type=int, default=10, help="Warmup requests before timing")
    parser.add_argument("--parent-phone", default=os.getenv("PARENT_PHONE", ""))
    parser.add_argument("--parent-pin", default=os.getenv("PARENT_PIN", ""))
    parser.add_argument("--admin-phone", default=os.getenv("ADMIN_PHONE", ""))
    parser.add_argument("--admin-password", default=os.getenv("ADMIN_PASSWORD", ""))
    parser.add_argument("--spread-client-ip", action="store_true", help="Send distinct synthetic X-Forwarded-For per worker")
    parser.add_argument("--json-out", default="", help="Optional path to write JSON metrics")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    parsed = urllib.parse.urlparse(args.base_url)

    parent_token: Optional[str] = None
    admin_token: Optional[str] = None
    student_id: Optional[int] = None

    if args.mode in ("auth-read", "deadline-500"):
        if args.parent_phone and args.parent_pin:
            parent_token = login_token(
                parsed,
                f"{parsed.path.rstrip('/')}/api/auth/parent-login",
                {"phone": args.parent_phone, "pin": args.parent_pin},
                args.timeout,
                "10.200.0.1",
            )
            if parent_token:
                student_id = fetch_first_student_id(parsed, parent_token, args.timeout)
        else:
            print("[info] PARENT_PHONE/PARENT_PIN not provided; authenticated parent endpoints skipped.", file=sys.stderr)

        if args.mode == "auth-read" and args.admin_phone and args.admin_password:
            admin_token = login_token(
                parsed,
                f"{parsed.path.rstrip('/')}/api/auth/login",
                {"phone": args.admin_phone, "password": args.admin_password},
                args.timeout,
                "10.200.0.2",
            )

    specs = build_endpoints(args.mode, parsed.path, parent_token, admin_token, student_id)
    weighted_specs: List[EndpointSpec] = []
    for sp in specs:
        weighted_specs.extend([sp] * max(1, sp.weight))

    # Warmup
    if args.warmup > 0:
        conn = build_connection(parsed, args.timeout)
        try:
            for _ in range(args.warmup):
                sp = weighted_specs[0]
                conn.request("GET", sp.path, headers={"Accept": "application/json"})
                conn.getresponse().read()
        except Exception:
            pass
        finally:
            conn.close()

    bucket = TokenBucket(args.rps)
    t_start = time.monotonic()
    stop_at = t_start + args.duration
    all_samples: List[Sample] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        futures = [
            pool.submit(
                worker_loop,
                i,
                parsed,
                weighted_specs,
                stop_at,
                bucket,
                args.timeout,
                parent_token,
                admin_token,
                args.spread_client_ip,
            )
            for i in range(args.concurrency)
        ]
        for fut in concurrent.futures.as_completed(futures):
            all_samples.extend(fut.result())

    actual_duration = time.monotonic() - t_start
    overall = summarize(all_samples, actual_duration)

    grouped: Dict[str, List[Sample]] = {}
    for s in all_samples:
        grouped.setdefault(s.endpoint, []).append(s)
    by_endpoint = {k: summarize(v, actual_duration) for k, v in grouped.items()}

    print_report(overall, by_endpoint, args)

    if args.json_out:
        out_doc = {
            "config": vars(args),
            "actual_duration_s": round(actual_duration, 3),
            "overall": overall,
            "by_endpoint": by_endpoint,
        }
        with open(args.json_out, "w", encoding="utf-8") as fh:
            json.dump(out_doc, fh, indent=2)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
