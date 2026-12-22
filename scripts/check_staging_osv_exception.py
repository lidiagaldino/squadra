#!/usr/bin/env python3
"""Apply the single staging-only OpenTelemetry advisory exception to scan JSON."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

EXCEPTION_PATH = Path("security/staging-osv-exception.json")
ADVISORY = "GHSA-ccrj-gw8r-854m"
PACKAGE = "io.opentelemetry:opentelemetry-api"
VERSION = "1.62.0"
TRIVY_ALIASES = {"CVE-2026-118259"}


class PolicyError(ValueError):
    pass


def load_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise PolicyError(f"Scanner report must be a JSON object: {path}")
    return value


def exception_is_current(config: dict[str, Any], today: date) -> bool:
    expected = {
        "environment": "staging",
        "advisory": ADVISORY,
        "package": PACKAGE,
        "version": VERSION,
    }
    if any(config.get(key) != value for key, value in expected.items()):
        raise PolicyError("Staging exception does not match its approved scope")
    try:
        review_by = date.fromisoformat(str(config["review_by"]))
    except (KeyError, ValueError) as error:
        raise PolicyError("Staging exception review date is invalid") from error
    aliases = config.get("trivy_aliases")
    if not isinstance(aliases, list) or set(aliases) != TRIVY_ALIASES:
        raise PolicyError("Staging exception container alias mapping is invalid")
    return today <= review_by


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


def is_exact_exception(
    finding: dict[str, str], *, advisory_aliases: set[str] | None = None
) -> bool:
    identifiers = set(finding.get("ids", "").split(","))
    if finding.get("version") != VERSION:
        return False

    if finding.get("scanner") == "osv":
        return finding.get("name", "") == PACKAGE and ADVISORY in identifiers

    purl = finding.get("purl", "")
    normalized_purl = purl.split("?", maxsplit=1)[0].split("#", maxsplit=1)[0]
    exact_container_dependency = (
        normalized_purl == "pkg:maven/io.opentelemetry/opentelemetry-api@1.62.0"
    )
    if not exact_container_dependency:
        return False
    return ADVISORY in identifiers or bool(identifiers & (advisory_aliases or set()))


def evaluate(
    findings: list[dict[str, str]],
    *,
    allow_staging_exception: bool,
    exception_config: dict[str, Any],
    today: date,
) -> list[dict[str, str]]:
    if not findings:
        return []
    if not allow_staging_exception:
        return findings
    if not exception_is_current(exception_config, today):
        raise PolicyError("Staging exception review deadline has expired")
    trivy_aliases = set(exception_config["trivy_aliases"])
    advisory_aliases = {
        identifier
        for finding in findings
        if finding.get("scanner") == "osv" and is_exact_exception(finding)
        for identifier in finding.get("ids", "").split(",")
    }
    unexpected = [
        finding
        for finding in findings
        if not is_exact_exception(
            finding, advisory_aliases=advisory_aliases | trivy_aliases
        )
    ]
    if unexpected:
        return unexpected
    return []


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--osv-json", type=Path)
    parser.add_argument("--trivy-json", type=Path, action="append", default=[])
    parser.add_argument("--environment", required=True)
    parser.add_argument("--allow-staging-exception", action="store_true")
    parser.add_argument("--scanner-exit-code", type=int, default=0)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        if args.environment != "staging" and args.allow_staging_exception:
            raise PolicyError("The advisory exception is restricted to staging")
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
            allow_staging_exception=args.allow_staging_exception,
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
            print(
                f"Staging-only exception accepted {ADVISORY} for {PACKAGE}@{VERSION}; "
                f"review by {exception_config['review_by']}. OSV finding remains open."
            )
        else:
            print("Security scan reports no vulnerabilities.")
        return 0
    except (OSError, json.JSONDecodeError, PolicyError) as error:
        print(f"Security policy could not validate scan results: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
