locals {
  required_services = toset([
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "serviceusage.googleapis.com",
    "sts.googleapis.com",
  ])

  secret_access = {
    web_auth0_client = {
      secret = "auth0-client-secret"
      email  = google_service_account.web.email
    }
    web_auth0_session = {
      secret = "auth0-session-secret"
      email  = google_service_account.web.email
    }
    api_db_runtime = {
      secret = "db-runtime-password"
      email  = google_service_account.api.email
    }
    migration_db = {
      secret = "db-migration-password"
      email  = google_service_account.migration.email
    }
  }
}

data "google_project" "staging" {
  project_id = var.project_id
}

resource "google_project_service" "required" {
  for_each = local.required_services

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_artifact_registry_repository" "staging" {
  location      = var.region
  repository_id = "squadra-staging"
  description   = "Reviewed Squadra staging OCI images"
  format        = "DOCKER"
  mode          = "STANDARD_REPOSITORY"

  depends_on = [google_project_service.required]
}

resource "google_service_account" "web" {
  account_id   = "squadra-web-staging"
  display_name = "Squadra staging Next.js runtime"
}

resource "google_service_account" "api" {
  account_id   = "squadra-api-staging"
  display_name = "Squadra staging Quarkus runtime"
}

resource "google_service_account" "migration" {
  account_id   = "squadra-migrate-staging"
  display_name = "Squadra one-shot Flyway migration job"
}

resource "google_service_account" "deployer" {
  account_id   = "squadra-deployer-staging"
  display_name = "GitHub Actions staging deployment via WIF"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "squadra-staging-github"
  display_name              = "Squadra staging GitHub Actions"
  description               = "Restricted to the Squadra repository, main ref and staging environment."
  disabled                  = false

  depends_on = [google_project_service.required]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "squadra-staging-deploy"
  display_name                       = "Squadra staging deployment"
  description                        = "GitHub OIDC trust for one protected staging deployment environment."

  attribute_mapping = {
    "google.subject"                = "assertion.sub"
    "attribute.repository"          = "assertion.repository"
    "attribute.repository_id"       = "assertion.repository_id"
    "attribute.repository_owner_id" = "assertion.repository_owner_id"
    "attribute.ref"                 = "assertion.ref"
    "attribute.environment"         = "assertion.environment"
  }

  attribute_condition = "assertion.repository == '${var.github_repository}' && assertion.repository_id == '${var.github_repository_id}' && assertion.repository_owner_id == '${var.github_repository_owner_id}' && assertion.ref == 'refs/heads/${var.github_deploy_branch}' && assertion.environment == '${var.github_deploy_environment}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "github_deployer" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repository}"
}

resource "google_project_iam_member" "deployer_run_developer" {
  project = var.project_id
  role    = "roles/run.developer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Cloud Run Developer intentionally cannot change service IAM policies. The
# deployer needs that one permission to bind the web runtime identity to the
# API service; no project-wide Cloud Run Admin grant is needed.
resource "google_project_iam_custom_role" "deployer_service_iam" {
  role_id     = "squadraStagingServiceIam"
  title       = "Squadra staging service IAM binding"
  description = "Allows the staging deployer to bind the web runtime identity to the API service."
  permissions = ["run.services.setIamPolicy"]
  stage       = "GA"
}

resource "google_project_iam_member" "deployer_service_iam" {
  project = var.project_id
  role    = google_project_iam_custom_role.deployer_service_iam.name
  member  = "serviceAccount:${google_service_account.deployer.email}"

  condition {
    title       = "staging_api_invoker_binding_only"
    description = "Limit service IAM policy changes to the staging API service."
    expression  = "resource.name.endsWith('/services/squadra-api-staging')"
  }
}

resource "google_project_iam_member" "deployer_service_usage" {
  project = var.project_id
  role    = "roles/serviceusage.serviceUsageConsumer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_artifact_registry_repository_iam_member" "deployer_writer" {
  project    = var.project_id
  location   = google_artifact_registry_repository.staging.location
  repository = google_artifact_registry_repository.staging.repository_id
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_service_account_iam_member" "deployer_can_attach_runtime" {
  for_each = {
    web       = google_service_account.web.name
    api       = google_service_account.api.name
    migration = google_service_account.migration.name
  }

  service_account_id = each.value
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_secret_manager_secret" "runtime" {
  for_each = toset([
    "auth0-client-secret",
    "auth0-session-secret",
    "db-runtime-password",
    "db-migration-password",
  ])

  secret_id = each.value
  replication {
    auto {}
  }

  depends_on = [google_project_service.required]
}

resource "google_secret_manager_secret_iam_member" "runtime_access" {
  for_each = local.secret_access

  project   = var.project_id
  secret_id = google_secret_manager_secret.runtime[each.value.secret].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${each.value.email}"
}

resource "google_billing_budget" "staging" {
  count = var.enable_budget_alerts ? 1 : 0

  billing_account = var.billing_account_id
  display_name    = "Squadra staging budget alert (not a spending cap)"
  budget_filter {
    projects = ["projects/${var.project_id}"]
  }
  amount {
    specified_amount {
      currency_code = "USD"
      units         = tostring(var.monthly_budget_alert_usd)
    }
  }
  threshold_rules {
    threshold_percent = 0.5
  }
  threshold_rules {
    threshold_percent = 0.9
  }
  threshold_rules {
    threshold_percent = 1.0
  }

  lifecycle {
    precondition {
      condition     = var.billing_account_id != ""
      error_message = "Set billing_account_id before enabling budget alerts."
    }
    precondition {
      condition     = var.monthly_budget_alert_usd > 0
      error_message = "The budget alert amount must be greater than zero."
    }
  }
}
