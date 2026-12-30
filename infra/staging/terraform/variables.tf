variable "project_id" {
  description = "Dedicated GCP project ID for Squadra synthetic staging."
  type        = string
}

variable "region" {
  description = "Cloud Run and Artifact Registry region; confirm São Paulo pricing first."
  type        = string
  default     = "southamerica-east1"
}

variable "github_repository" {
  description = "Exact GitHub owner/repository trusted by Workload Identity Federation."
  type        = string
  default     = "lidiagaldino/squadra"
}

variable "github_repository_id" {
  description = "Immutable GitHub repository ID used to restrict the WIF provider trust."
  type        = string

  validation {
    condition     = can(regex("^[0-9]+$", var.github_repository_id))
    error_message = "github_repository_id must be the numeric GitHub repository ID."
  }
}

variable "github_repository_owner_id" {
  description = "Immutable GitHub owner ID used to restrict the WIF provider trust."
  type        = string

  validation {
    condition     = can(regex("^[0-9]+$", var.github_repository_owner_id))
    error_message = "github_repository_owner_id must be the numeric GitHub owner ID."
  }
}

variable "github_deploy_branch" {
  description = "Only this branch can request the staging deployment identity."
  type        = string
  default     = "main"

  validation {
    condition     = var.github_deploy_branch == "main"
    error_message = "The staging deploy identity is restricted to main."
  }
}

variable "github_deploy_environment" {
  description = "GitHub protected environment required by the WIF condition."
  type        = string
  default     = "staging"
}

variable "enable_budget_alerts" {
  description = "Owner-approved alert only; this is not a hard billing cap."
  type        = bool
  default     = false
}

variable "billing_account_id" {
  description = "Required only when owner-approved budget alerts are enabled."
  type        = string
  default     = ""
}

variable "monthly_budget_alert_brl" {
  description = "Owner-approved monthly staging alert amount in BRL; this does not cap spending."
  type        = number
  default     = 5
}
