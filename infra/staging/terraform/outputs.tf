output "artifact_registry_repository" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.staging.repository_id}"
}

output "artifact_registry_repository_id" {
  value = google_artifact_registry_repository.staging.repository_id
}

output "project_number" {
  value = data.google_project.staging.number
}

output "staging_api_base_url" {
  value = "https://squadra-api-staging-${data.google_project.staging.number}.${var.region}.run.app"
}

output "staging_web_base_url" {
  value = "https://squadra-web-staging-${data.google_project.staging.number}.${var.region}.run.app"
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
