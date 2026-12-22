output "artifact_registry_repository" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.staging.repository_id}"
}

output "github_workload_identity_provider" {
  value = google_iam_workload_identity_pool_provider.github.name
}

output "github_deployer_service_account" {
  value = google_service_account.deployer.email
}

output "web_runtime_service_account" {
  value = google_service_account.web.email
}

output "api_runtime_service_account" {
  value = google_service_account.api.email
}

output "migration_service_account" {
  value = google_service_account.migration.email
}
