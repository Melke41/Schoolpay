import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

/**
 * SchoolPay k6 Load & Reliability Baseline
 *
 * Target production scale (Step 1 sizing):
 *   - 30+ schools, ~1,000+ students/school (30,000+ students)
 *   - ~500+ concurrent parents hitting checkout at monthly fee deadline
 *
 * Profiles (via -e PROFILE=...):
 *   - smoke         : 20 VUs for 15s against public health & client-config
 *   - deadline-500  : ramps to 500 concurrent VUs (public + authenticated parent read/checkout mix)
 *   - admin-reads   : school admin dashboard/students/audit-logs baseline
 */

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const PROFILE = __ENV.PROFILE || "smoke";
const PARENT_PHONE = __ENV.PARENT_PHONE || "";
const PARENT_PIN = __ENV.PARENT_PIN || "";
const ADMIN_PHONE = __ENV.ADMIN_PHONE || "";
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || "";
const SPREAD_IP = (__ENV.SPREAD_IP || "false") === "true";

const rateLimitedRate = new Rate("http_429_rate");
const publicLatency = new Trend("public_endpoint_duration", true);
const parentReadLatency = new Trend("parent_read_duration", true);
const adminReadLatency = new Trend("admin_read_duration", true);

function buildOptions() {
  if (PROFILE === "deadline-500") {
    return {
      scenarios: {
        parent_deadline_surge: {
          executor: "ramping-vus",
          startVUs: 25,
          stages: [
            { duration: "20s", target: 150 },
            { duration: "30s", target: 500 },
            { duration: "60s", target: 500 },
            { duration: "20s", target: 0 },
          ],
          gracefulRampDown: "10s",
        },
      },
      thresholds: {
        http_req_failed: ["rate<0.01"],
        public_endpoint_duration: ["p(95)<250", "p(99)<500"],
        parent_read_duration: ["p(95)<1000", "p(99)<2000"],
      },
    };
  }

  if (PROFILE === "admin-reads") {
    return {
      scenarios: {
        admin_portal_reads: {
          executor: "constant-vus",
          vus: Number(__ENV.VUS || 20),
          duration: __ENV.DURATION || "30s",
        },
      },
      thresholds: {
        http_req_failed: ["rate<0.01"],
        admin_read_duration: ["p(95)<800", "p(99)<1500"],
      },
    };
  }

  if (PROFILE === "full-workflow" || PROFILE === "breaking-point") {
    const stages = PROFILE === "breaking-point"
      ? [
          { duration: "15s", target: 25 },
          { duration: "15s", target: 50 },
          { duration: "15s", target: 100 },
          { duration: "15s", target: 200 },
          { duration: "15s", target: 400 },
          { duration: "15s", target: 600 },
          { duration: "10s", target: 0 },
        ]
      : [
          { duration: "15s", target: Number(__ENV.VUS || 50) },
          { duration: "30s", target: Number(__ENV.VUS || 50) },
          { duration: "10s", target: 0 },
        ];
    return {
      scenarios: {
        full_workflow: {
          executor: "ramping-vus",
          startVUs: 10,
          stages,
          gracefulRampDown: "10s",
        },
      },
      thresholds: {
        http_req_failed: ["rate<0.05"],
        parent_read_duration: ["p(95)<1000", "p(99)<2000"],
      },
    };
  }

  return {
    scenarios: {
      public_smoke: {
        executor: "constant-vus",
        vus: Number(__ENV.VUS || 20),
        duration: __ENV.DURATION || "10s",
      },
    },
    thresholds: {
      http_req_failed: ["rate<0.01"],
      public_endpoint_duration: ["p(95)<250", "p(99)<500"],
    },
  };
}

export const options = buildOptions();

function vuHeaders(token) {
  const headers = { Accept: "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (SPREAD_IP) {
    const o3 = (Math.floor(__VU / 250) % 250) + 1;
    const o4 = (__VU % 250) + 1;
    headers["X-Forwarded-For"] = `10.200.${o3}.${o4}`;
  }
  return headers;
}

export function setup() {
  let parentToken = null;
  let studentId = null;
  let adminToken = null;

  if (PARENT_PHONE && PARENT_PIN) {
    const loginRes = http.post(
      `${BASE_URL}/api/auth/parent-login`,
      JSON.stringify({ phone: PARENT_PHONE, pin: PARENT_PIN }),
      { headers: { "Content-Type": "application/json", "X-Forwarded-For": "10.200.0.1" } }
    );
    if (loginRes.status === 200) {
      const body = loginRes.json();
      parentToken = body?.data?.token || body?.data?.accessToken || null;
      if (parentToken) {
        const dashRes = http.get(`${BASE_URL}/api/parent/dashboard`, { headers: vuHeaders(parentToken) });
        if (dashRes.status === 200) {
          const students = dashRes.json()?.data?.students || [];
          if (students.length > 0) {
            studentId = students[0].studentId;
          }
        }
      }
    }
  }

  if (ADMIN_PHONE && ADMIN_PASSWORD) {
    const adminRes = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({ phone: ADMIN_PHONE, password: ADMIN_PASSWORD }),
      { headers: { "Content-Type": "application/json", "X-Forwarded-For": "10.200.0.2" } }
    );
    if (adminRes.status === 200) {
      const body = adminRes.json();
      adminToken = body?.data?.token || body?.data?.accessToken || null;
    }
  }

  return { parentToken, studentId, adminToken };
}

export default function (data) {
  group("public_baseline", () => {
    const h = http.get(`${BASE_URL}/api/health`, { headers: vuHeaders(null) });
    publicLatency.add(h.timings.duration);
    rateLimitedRate.add(h.status === 429);
    check(h, { "health 200": (r) => r.status === 200 });

    const cfg = http.get(`${BASE_URL}/api/reference/client-config`, { headers: vuHeaders(null) });
    publicLatency.add(cfg.timings.duration);
    rateLimitedRate.add(cfg.status === 429);
    check(cfg, { "client-config 200": (r) => r.status === 200 });
  });

  if (data.parentToken && (PROFILE === "deadline-500" || PROFILE === "smoke")) {
    group("parent_portal_reads", () => {
      const dash = http.get(`${BASE_URL}/api/parent/dashboard`, { headers: vuHeaders(data.parentToken) });
      parentReadLatency.add(dash.timings.duration);
      rateLimitedRate.add(dash.status === 429);
      check(dash, { "parent dashboard 200": (r) => r.status === 200 });

      if (data.studentId) {
        const feeStatus = http.get(`${BASE_URL}/api/parent/students/${data.studentId}/fee-status`, {
          headers: vuHeaders(data.parentToken),
        });
        parentReadLatency.add(feeStatus.timings.duration);
        rateLimitedRate.add(feeStatus.status === 429);
        check(feeStatus, { "student fee-status 200": (r) => r.status === 200 });
      }

      const history = http.get(`${BASE_URL}/api/parent/payments/history?page=0&size=20`, {
        headers: vuHeaders(data.parentToken),
      });
      parentReadLatency.add(history.timings.duration);
      rateLimitedRate.add(history.status === 429);
      check(history, { "parent payment history 200": (r) => r.status === 200 });
    });
  }

  if (data.adminToken && PROFILE === "admin-reads") {
    group("admin_portal_reads", () => {
      const stats = http.get(`${BASE_URL}/api/admin/dashboard/stats`, { headers: vuHeaders(data.adminToken) });
      adminReadLatency.add(stats.timings.duration);
      rateLimitedRate.add(stats.status === 429);
      check(stats, { "admin stats 200": (r) => r.status === 200 });

      const students = http.get(`${BASE_URL}/api/admin/students?page=0&size=20`, {
        headers: vuHeaders(data.adminToken),
      });
      adminReadLatency.add(students.timings.duration);
      rateLimitedRate.add(students.status === 429);
      check(students, { "admin students 200": (r) => r.status === 200 });

      const logs = http.get(`${BASE_URL}/api/admin/audit-logs?page=0&size=20`, {
        headers: vuHeaders(data.adminToken),
      });
      adminReadLatency.add(logs.timings.duration);
      rateLimitedRate.add(logs.status === 429);
      check(logs, { "admin audit logs 200": (r) => r.status === 200 });
    });
  }

  if (PROFILE === "full-workflow" || PROFILE === "breaking-point") {
    group("full_workflow_mix", () => {
      if (data.parentToken) {
        const dash = http.get(`${BASE_URL}/api/parent/dashboard`, { headers: vuHeaders(data.parentToken) });
        parentReadLatency.add(dash.timings.duration);
        check(dash, { "parent dashboard 200": (r) => r.status === 200 });

        if (data.studentId) {
          const feeStatus = http.get(`${BASE_URL}/api/parent/students/${data.studentId}/fee-status`, {
            headers: vuHeaders(data.parentToken),
          });
          parentReadLatency.add(feeStatus.timings.duration);
          check(feeStatus, { "fee listing 200": (r) => r.status === 200 });

          const initPayload = JSON.stringify({
            studentId: data.studentId,
            feeTypeId: Number(__ENV.FEE_TYPE_ID || 1),
            month: 11,
            year: 2026,
            paymentMethod: "CHAPA",
            amount: 1500.0,
          });
          const initRes = http.post(`${BASE_URL}/api/payments/initiate`, initPayload, {
            headers: { ...vuHeaders(data.parentToken), "Content-Type": "application/json" },
          });
          check(initRes, { "chapa initiate <500": (r) => r.status < 500 });
        }
      }

      const webhookPayload = JSON.stringify({
        event: "charge.success",
        tx_ref: `K6-BURST-${__VU}-${__ITER}`,
        reference: `CHAPA-${__VU}-${__ITER}`,
        status: "success",
        amount: "1537.50",
        currency: "ETB",
      });
      const whRes = http.post(`${BASE_URL}/api/payments/webhook/chapa`, webhookPayload, {
        headers: { ...vuHeaders(null), "Content-Type": "application/json" },
      });
      check(whRes, { "chapa webhook <500": (r) => r.status < 500 });

      if (data.adminToken && __ITER % 10 === 0) {
        const stats = http.get(`${BASE_URL}/api/admin/dashboard/stats`, { headers: vuHeaders(data.adminToken) });
        adminReadLatency.add(stats.timings.duration);
        check(stats, { "admin dashboard 200": (r) => r.status === 200 });

        const report = http.get(`${BASE_URL}/api/admin/reports/monthly?month=11&year=2026`, {
          headers: vuHeaders(data.adminToken),
        });
        adminReadLatency.add(report.timings.duration);
        check(report, { "monthly report 200": (r) => r.status === 200 });
      }
    });
  }

  sleep(0.2);
}
