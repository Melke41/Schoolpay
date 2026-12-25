"""Render deployment configuration with synthetic values. No daemon or credentials needed."""
import json
import os
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
cmd = ["docker", "compose", "--env-file", "/dev/null", "-f", "docker-compose.prod.yml",
       "config", "--format", "json"]
required = ["DB_URL", "DB_USERNAME", "DB_PASSWORD", "JWT_SECRET", "STAFF_MFA_KEY",
            "APP_CORS_ALLOWED_ORIGINS", "BACKEND_IMAGE", "FRONTEND_IMAGE", "SPRING_PROFILES_ACTIVE"]
env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"],
       **{key: "fixture" for key in required}}


def render(**overrides):
    return subprocess.run(cmd, cwd=root, env={**env, **overrides}, capture_output=True, text=True)


for key in required:
    assert render(**{key: ""}).returncode != 0, key
for profile in ("staging", "prod"):
    result = render(SPRING_PROFILES_ACTIVE=profile, SEED_TEST_DATA="true", COOKIE_SECURE="false")
    result.check_returncode()
    services = json.loads(result.stdout)["services"]
    for service in services.values():
        assert service["read_only"] and "ALL" in service["cap_drop"]
        assert "no-new-privileges:true" in service["security_opt"]
        assert all(port["host_ip"] == "127.0.0.1" for port in service["ports"])
    backend = services["backend"]
    settings = backend["environment"]
    assert settings["SPRING_PROFILES_ACTIVE"] == profile
    assert settings["COOKIE_SECURE"] == "true" and settings["SEED_TEST_DATA"] == "false"
    assert backend["healthcheck"]["test"][-1].endswith("/actuator/health/readiness")
    assert backend["stop_grace_period"] == "1m0s", backend["stop_grace_period"]
    props = (root / f"backend/src/main/resources/application-{profile}.properties").read_text()
    assert "management.endpoint.health.show-components=never" in props
    if profile == "staging":
        assert "payment.chapa.sandbox-mode=true" in props

for file in ("scripts/nginx/schoolpay.conf", "nginx/nginx.prod.conf", "nginx/schoolpay.conf"):
    config = (root / file).read_text()
    assert "$proxy_add_x_forwarded_for" not in config
    assert "proxy_set_header X-Forwarded-For $remote_addr;" in config
print("Infrastructure configuration checks passed")
