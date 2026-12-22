import contextlib
import io
import json
import unittest
from datetime import date
from unittest.mock import patch

from scripts.check_staging_osv_exception import (
    EXCEPTION_PATH,
    PolicyError,
    approved_exceptions,
    evaluate,
    main,
)


class StagingExceptionPolicyTest(unittest.TestCase):
    def setUp(self):
        self.config = json.loads(EXCEPTION_PATH.read_text(encoding="utf-8"))
        entries = {entry["advisory"]: entry for entry in self.config["exceptions"]}
        self.otel = entries["GHSA-ccrj-gw8r-854m"]
        self.hibernate = entries["GHSA-frpp-8pwq-hjrx"]
        self.otel_osv = {
            "scanner": "osv",
            "id": "GHSA-ccrj-gw8r-854m",
            "ids": "CVE-2026-118259,GHSA-ccrj-gw8r-854m",
            "name": self.otel["package"],
            "version": self.otel["version"],
        }
        self.hibernate_osv = {
            "scanner": "osv",
            "id": "GHSA-frpp-8pwq-hjrx",
            "ids": "CVE-2025-14969,GHSA-frpp-8pwq-hjrx",
            "name": self.hibernate["package"],
            "version": self.hibernate["version"],
        }
        self.otel_trivy = {
            "scanner": "container",
            "id": "CVE-2026-118259",
            "ids": "CVE-2026-118259",
            "name": self.otel["package"],
            "version": self.otel["version"],
            "purl": self.otel["purl"],
        }
        self.hibernate_trivy = {
            "scanner": "container",
            "id": "CVE-2025-14969",
            "ids": "CVE-2025-14969",
            "name": self.hibernate["package"],
            "version": self.hibernate["version"],
            "purl": self.hibernate["purl"],
        }

    def test_exact_osv_advisories_and_trivy_aliases_are_staging_only(self):
        findings = [
            self.otel_osv,
            self.hibernate_osv,
            self.otel_trivy,
            self.hibernate_trivy,
        ]
        self.assertEqual(
            [],
            evaluate(
                findings,
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 10),
            ),
        )

    def test_unknown_vulnerability_is_not_accepted_with_approved_findings(self):
        unknown = {
            **self.hibernate_trivy,
            "id": "CVE-2099-99999",
            "ids": "CVE-2099-99999",
        }
        self.assertEqual(
            [unknown],
            evaluate(
                [self.otel_trivy, self.hibernate_trivy, unknown],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 10),
            ),
        )

    def test_package_version_and_purl_must_match_each_exception(self):
        for finding in (self.otel_trivy, self.hibernate_trivy):
            for mutation in (
                {"version": "99.0.0"},
                {"purl": "pkg:maven/other/unrelated@1.0.0"},
                {"ids": "CVE-2099-99999", "id": "CVE-2099-99999"},
            ):
                changed = {**finding, **mutation}
                with self.subTest(finding=finding["name"], mutation=mutation):
                    self.assertEqual(
                        [changed],
                        evaluate(
                            [changed],
                            allow_staging_exception=True,
                            exception_config=self.config,
                            today=date(2027, 3, 10),
                        ),
                    )

        wrong_package = {**self.hibernate_osv, "name": "org.other:hibernate-reactive-core"}
        wrong_osv_version = {**self.otel_osv, "version": "1.67.0"}
        self.assertEqual(
            [wrong_package, wrong_osv_version],
            evaluate(
                [wrong_package, wrong_osv_version],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 10),
            ),
        )

    def test_trivy_cve_aliases_map_only_to_their_exact_advisory_dependency(self):
        self.assertEqual(
            [],
            evaluate(
                [self.hibernate_trivy],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 10),
            ),
        )
        wrong_package = {**self.hibernate_trivy, "purl": self.otel["purl"]}
        self.assertEqual(
            [wrong_package],
            evaluate(
                [wrong_package],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 10),
            ),
        )

    def test_hibernate_review_deadline_is_earlier_and_expires_independently(self):
        self.assertEqual(
            [],
            evaluate(
                [self.hibernate_trivy],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 11),
            ),
        )
        self.assertEqual(
            [self.hibernate_trivy],
            evaluate(
                [self.hibernate_trivy],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 12),
            ),
        )
        self.assertEqual(
            [],
            evaluate(
                [self.otel_trivy],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 12),
            ),
        )
        self.assertEqual(
            [self.otel_trivy],
            evaluate(
                [self.otel_trivy],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 4, 1),
            ),
        )

    def test_exception_configuration_cannot_be_broadened_or_extended(self):
        mutations = (
            lambda config: config["exceptions"][1]["trivy_aliases"].append("CVE-2099-1"),
            lambda config: config["exceptions"][1].update(version="3.4.x"),
            lambda config: config["exceptions"][1].update(review_by="2027-03-12"),
            lambda config: config["exceptions"].append(config["exceptions"][1].copy()),
            lambda config: config.update(scope="all environments"),
            lambda config: config["controls"].pop(),
        )
        for mutate in mutations:
            config = json.loads(json.dumps(self.config))
            mutate(config)
            with self.subTest(config=config):
                with self.assertRaises(PolicyError):
                    approved_exceptions(config)

    def test_production_and_normal_ci_do_not_apply_staging_exceptions(self):
        self.assertEqual(
            [self.hibernate_trivy],
            evaluate(
                [self.hibernate_trivy],
                allow_staging_exception=False,
                exception_config=self.config,
                today=date(2027, 3, 10),
            ),
        )
        stderr = io.StringIO()
        with patch(
            "sys.argv",
            ["check_staging_osv_exception.py", "--environment", "production", "--allow-approved-staging-exceptions"],
        ):
            with contextlib.redirect_stderr(stderr):
                self.assertEqual(1, main())
        self.assertIn("restricted to staging", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
