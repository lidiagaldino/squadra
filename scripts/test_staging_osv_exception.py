import unittest
from datetime import date

from scripts.check_staging_osv_exception import (
    ADVISORY,
    PACKAGE,
    VERSION,
    PolicyError,
    evaluate,
)


class StagingExceptionPolicyTest(unittest.TestCase):
    def setUp(self):
        self.config = {
            "environment": "staging",
            "advisory": ADVISORY,
            "package": PACKAGE,
            "version": VERSION,
            "review_by": "2027-03-31",
            "trivy_aliases": ["CVE-2026-118259"],
        }
        self.allowed = {
            "scanner": "osv",
            "id": "GHSA-ccrj-gw8r-854m",
            "ids": "CVE-2026-118259,GHSA-ccrj-gw8r-854m",
            "name": PACKAGE,
            "version": VERSION,
        }

    def test_exact_advisory_and_dependency_are_allowed_only_for_staging(self):
        self.assertEqual(
            [],
            evaluate(
                [self.allowed],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 30),
            ),
        )

    def test_other_vulnerability_is_never_allowed(self):
        other = {**self.allowed, "id": "GHSA-other", "ids": "GHSA-other"}
        self.assertEqual(
            [other],
            evaluate(
                [self.allowed, other],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 30),
            ),
        )

    def test_other_package_or_version_is_not_allowed(self):
        for finding in (
            {**self.allowed, "name": "org.example:opentelemetry-api"},
            {**self.allowed, "version": "1.67.0"},
            {
                "scanner": "container",
                "id": ADVISORY,
                "ids": ADVISORY,
                "name": "opentelemetry-api",
                "version": VERSION,
                "purl": "",
            },
        ):
            with self.subTest(finding=finding):
                self.assertEqual(
                    [finding],
                    evaluate(
                        [finding],
                        allow_staging_exception=True,
                        exception_config=self.config,
                        today=date(2027, 3, 30),
                    ),
                )

    def test_exact_trivy_alias_matches_the_osv_advisory_for_the_exact_dependency(self):
        cve = {
            "scanner": "container",
            "id": "CVE-2026-118259",
            "ids": "CVE-2026-118259",
            "name": "io.opentelemetry:opentelemetry-api",
            "version": VERSION,
            "purl": "pkg:maven/io.opentelemetry/opentelemetry-api@1.62.0",
        }
        self.assertEqual(
            [],
            evaluate(
                [cve],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 30),
            ),
        )
        unrelated = {**cve, "id": "CVE-2026-118260", "ids": "CVE-2026-118260"}
        self.assertEqual(
            [unrelated],
            evaluate(
                [unrelated],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 3, 30),
            ),
        )

    def test_expired_or_broadened_exception_fails_closed(self):
        with self.assertRaises(PolicyError):
            evaluate(
                [self.allowed],
                allow_staging_exception=True,
                exception_config=self.config,
                today=date(2027, 4, 1),
            )
        with self.assertRaises(PolicyError):
            evaluate(
                [self.allowed],
                allow_staging_exception=True,
                exception_config={**self.config, "environment": "production"},
                today=date(2027, 3, 30),
            )
        with self.assertRaises(PolicyError):
            evaluate(
                [self.allowed],
                allow_staging_exception=True,
                exception_config={**self.config, "trivy_aliases": ["CVE-2026-118260"]},
                today=date(2027, 3, 30),
            )

    def test_normal_ci_does_not_apply_the_staging_exception(self):
        self.assertEqual(
            [self.allowed],
            evaluate(
                [self.allowed],
                allow_staging_exception=False,
                exception_config=self.config,
                today=date(2027, 3, 30),
            ),
        )


if __name__ == "__main__":
    unittest.main()
