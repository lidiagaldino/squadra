#!/usr/bin/env python3
"""Apply exact, expiring advisory exceptions to restricted staging scan reports."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

EXCEPTION_PATH = Path("security/staging-osv-exception.json")
EXCEPTION_SCOPE = (
    "owner-approved restricted Cloud Run staging with synthetic data only; production is denied"
)
REQUIRED_CONTROLS = {
    "Quarkus 3.40.2.1 BOM versions remain unchanged",
    "Cloud Run API ingress is routable, but Cloud Run IAM authentication is required and no public invoker binding is permitted",
    "Only the dedicated frontend runtime service account can invoke the API",
    "The Auth0 staging tenant disables self-registration and contains only owner-approved synthetic identities",
    "Staging API and web deployments remain capped at two instances each, use synthetic data, and do not enable external telemetry export",
    "The API reactive database pool remains capped at five connections per instance (maximum two API instances)",
    "Before deployment, verify monitoring for database pool saturation, request errors, and service availability",
    "Before deployment, verify and document database-pool recovery and Cloud Run revision rollback procedures",
    "No production release or real-data pilot is authorized",
}
APPROVED_EXCEPTIONS = {
    "GHSA-ccrj-gw8r-854m": {
        "package": "io.opentelemetry:opentelemetry-api",
        "version": "1.62.0",
        "purl": "pkg:maven/io.opentelemetry/opentelemetry-api@1.62.0",
        "trivy_aliases": {"CVE-2026-118259"},
        "latest_review_by": date(2027, 3, 31),
    },
    "GHSA-frpp-8pwq-hjrx": {
        "package": "org.hibernate.reactive:hibernate-reactive-core",
        "version": "3.4.10.Final",
        "purl": "pkg:maven/org.hibernate.reactive/hibernate-reactive-core@3.4.10.Final",
        "trivy_aliases": {"CVE-2025-14969"},
        "latest_review_by": date(2027, 3, 11),
    },
}


class PolicyError(ValueError):
    pass


def load_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise PolicyError(f"Scanner report must be a JSON object: {path}")
    return value


def approved_exceptions(config: dict[str, Any]) -> dict[str, dict[str, Any]]:
    if config.get("environment") != "staging" or config.get("scope") != EXCEPTION_SCOPE:
        raise PolicyError("Vulnerability exceptions are restricted to synthetic staging")
    controls = config.get("controls")
    if (
        not isinstance(controls, list)
        or len(controls) != len(REQUIRED_CONTROLS)
        or not all(isinstance(control, str) for control in controls)
    ):
        raise PolicyError("Staging compensating controls are incomplete or duplicated")
    if set(controls) != REQUIRED_CONTROLS:
        raise PolicyError("Staging compensating controls do not match the approved scope")

    entries = config.get("exceptions")
    if not isinstance(entries, list) or len(entries) != len(APPROVED_EXCEPTIONS):
        raise PolicyError("Staging exception list does not match approved advisories")

    parsed: dict[str, dict[str, Any]] = {}
    for entry in entries:
        if not isinstance(entry, dict):
            raise PolicyError("Staging exception entry is invalid")
        advisory = entry.get("advisory")
        if not isinstance(advisory, str):
            raise PolicyError("Staging exception advisory identifier is invalid")
        expected = APPROVED_EXCEPTIONS.get(advisory)
        if expected is None or advisory in parsed:
            raise PolicyError("Staging exception list contains an unknown or duplicate advisory")
        if any(entry.get(key) != expected[key] for key in ("package", "version", "purl")):
            raise PolicyError("Staging exception package, PURL, or version was broadened")
        aliases = entry.get("trivy_aliases")
        if (
            not isinstance(aliases, list)
            or len(aliases) != len(expected["trivy_aliases"])
            or not all(isinstance(alias, str) for alias in aliases)
        ):
            raise PolicyError("Staging exception container aliases are invalid")
        if set(aliases) != expected["trivy_aliases"]:
            raise PolicyError("Staging exception container aliases were broadened")
        try:
            review_by = date.fromisoformat(str(entry["review_by"]))
        except (KeyError, ValueError) as error:
            raise PolicyError("Staging exception review date is invalid") from error
        if review_by > expected["latest_review_by"]:
            raise PolicyError("Staging exception review date exceeds owner approval")
        parsed[advisory] = {**expected, "advisory": advisory, "review_by": review_by}

    if set(parsed) != set(APPROVED_EXCEPTIONS):
        raise PolicyError("Staging exception list omitted an approved advisory")
    return parsed


def osv_findings(report: dict[str, Any]) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    for result in report.get("results", []):
        if not isinstance(result, dict):
            raise PolicyError("OSV report has an invalid result entry")
        for package_result in result.get("packages", []):
            package = package_result.get("package", {})
            for vulnerability in package_result.get("vulnerabilities", []):
                identifiers = {
                    vulnerability.get("id", ""),
                    *vulnerability.get("aliases", []),
                }
                findings.append(
                    {
                        "scanner": "osv",
                        "id": next((item for item in identifiers if item), "unknown"),
                        "ids": ",".join(sorted(item for item in identifiers if item)),
                        "name": str(package.get("name", "")),
                        "version": str(package.get("version", "")),
                    }
                )
    return findings


def trivy_findings(report: dict[str, Any]) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    for result in report.get("Results", []):
        if not isinstance(result, dict):
            raise PolicyError("Container report has an invalid result entry")
        for vulnerability in result.get("Vulnerabilities") or []:
            identifier = str(vulnerability.get("VulnerabilityID", "unknown"))
            purl = str(vulnerability.get("PkgIdentifier", {}).get("PURL", ""))
            findings.append(
                {
                    "scanner": "container",
                    "id": identifier,
                    "ids": identifier,
                    "name": str(vulnerability.get("PkgName", "")),
                    "version": str(vulnerability.get("InstalledVersion", "")),
                    "purl": purl,
                }
            )
    return findings


def matches_exception(finding: dict[str, str], exception: dict[str, Any]) -> bool:
    identifiers = set(filter(None, finding.get("ids", "").split(",")))
    if finding.get("version") != exception["version"]:
        return False
    if finding.get("scanner") == "osv":
        return (
            finding.get("name", "") == exception["package"]
            and exception["advisory"] in identifiers
        )
    if finding.get("scanner") != "container":
        return False
    purl = finding.get("purl", "")
    normalized_purl = purl.split("?", maxsplit=1)[0].split("#", maxsplit=1)[0]
    return (
        normalized_purl == exception["purl"]
        and bool(identifiers & ({exception["advisory"]} | exception["trivy_aliases"]))
    )


def evaluate(
    findings: list[dict[str, str]],
    *,
    allow_staging_exception: bool,
    exception_config: dict[str, Any],
    today: date,
) -> list[dict[str, str]]:
    if not allow_staging_exception:
        return findings
    exceptions = approved_exceptions(exception_config)
    unexpected: list[dict[str, str]] = []
    for finding in findings:
        matching = next(
            (entry for entry in exceptions.values() if matches_exception(finding, entry)),
            None,
        )
        if matching is None or today > matching["review_by"]:
            unexpected.append(finding)
    return unexpected


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--osv-json", type=Path)
    parser.add_argument("--trivy-json", type=Path, action="append", default=[])
    parser.add_argument("--environment", required=True)
    parser.add_argument("--allow-approved-staging-exceptions", action="store_true")
    parser.add_argument("--scanner-exit-code", type=int, default=0)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        if args.environment != "staging" and args.allow_approved_staging_exceptions:
            raise PolicyError("Vulnerability exceptions are restricted to staging")
        if args.scanner_exit_code not in (0, 1):
            raise PolicyError("OSV Scanner failed before producing a usable result")

        findings: list[dict[str, str]] = []
        if args.osv_json:
            findings.extend(osv_findings(load_json(args.osv_json)))
        for path in args.trivy_json:
            findings.extend(trivy_findings(load_json(path)))
        if args.scanner_exit_code == 1 and not findings:
            raise PolicyError("OSV Scanner returned a vulnerability exit code without findings")

        exception_config = load_json(EXCEPTION_PATH)
        unexpected = evaluate(
            findings,
            allow_staging_exception=args.allow_approved_staging_exceptions,
            exception_config=exception_config,
            today=datetime.now(timezone.utc).date(),
        )
        if unexpected:
            print(f"Security policy failed with {len(unexpected)} finding(s).", file=sys.stderr)
            for finding in unexpected:
                print(
                    f"{finding['scanner']}: {finding['id']} {finding['name']}@{finding['version']}",
                    file=sys.stderr,
                )
            return 1
        if findings:
            exceptions = approved_exceptions(exception_config)
            accepted = sorted(
                f"{entry['advisory']} {entry['package']}@{entry['version']} until {entry['review_by']}"
                for entry in exceptions.values()
                if any(matches_exception(finding, entry) for finding in findings)
            )
            print("Staging-only exact exceptions accepted: " + "; ".join(accepted))
            print("Accepted vulnerability findings remain open; no remediation is implied.")
        else:
            print("Scanner reported 0 findings in the supplied reports.")
        return 0
    except (OSError, json.JSONDecodeError, PolicyError) as error:
        print(f"Security policy could not validate scan results: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
