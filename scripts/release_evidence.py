"""Validate fresh Surefire or Vitest JUnit evidence against the checkout."""
import argparse
import json
import os
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
# Keep critical controls required even if someone removes a source file.
REQUIRED = {
    "backend": {
        "com.schoolpay." + name for name in (
            "service.IdentityRecoveryIT", "RowLevelSecurityIT", "CrossTenantAttackIT",
            "fee.ConcurrentPaymentConfirmationIT", "ReconciliationIT", "GuardianLifecycleIT",
            "service.IncidentIT", "ReceiptFailurePlanIT",
        )
    },
    "frontend": {"src/api/client.test.ts", "src/store/authStore.test.ts",
                 "src/pages/parent/ParentPayPage.test.tsx"},
}


def inventory(component):
    if component == "backend":
        source = ROOT / "backend/src/test/java"
        return {".".join(path.relative_to(source).with_suffix("").parts)
                for path in source.rglob("*.java")
                if path.stem.endswith(("Test", "Tests", "IT"))
                and path.name != "AbstractPostgresIT.java"}
    source = ROOT / "frontend"
    return {path.relative_to(source).as_posix() for path in (source / "src").rglob("*")
            if path.name.endswith((".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx"))}


def verify(expected, reports):
    counts = {}
    for report in reports:
        root = ET.parse(report).getroot()
        for suite in root.iter("testsuite"):
            name = suite.attrib["name"]
            cases = suite.findall("testcase")
            if name in counts or not cases or len(cases) != int(suite.attrib["tests"]):
                raise ValueError(f"Duplicate, empty or incomplete suite: {name}")
            if any(int(suite.attrib[key]) for key in ("failures", "errors", "skipped")) or any(
                    case.find(status) is not None for case in cases
                    for status in ("failure", "error", "skipped")):
                raise ValueError(f"Failed or skipped tests: {name}")
            counts[name] = len(cases)
    if not expected or expected != counts.keys():
        raise ValueError(f"Missing suites: {sorted(expected - counts.keys())}, "
                         f"unexpected suites: {sorted(counts.keys() - expected)}")
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("component", choices=REQUIRED)
    parser.add_argument("path", type=Path, help="Surefire report directory or Vitest JUnit file")
    args = parser.parse_args()
    suites = inventory(args.component)
    missing = REQUIRED[args.component] - suites
    if missing:
        parser.error(f"Missing release controls: {sorted(missing)}")
    files = args.path.glob("TEST-*.xml") if args.component == "backend" else [args.path]
    results = verify(suites, files)
    print(json.dumps({"component": args.component, "sha": os.getenv("GITHUB_SHA"),
                      "tests": sum(results.values()), "suites": results}, sort_keys=True, indent=2))
