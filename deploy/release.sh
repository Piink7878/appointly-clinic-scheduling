#!/usr/bin/env bash
# ==============================================================================
# TokTickIT — release.sh (used by .github/workflows/deploy.yml)
# ==============================================================================
# WHAT THIS SCRIPT DOES
#   Update pre-provisioned resources only. Does not create SQL, IAM or secrets.
#   (Create those once with deploy/deploy.sh.)
#   Normal release : validate all resources -> verify image -> migrate ->
#                    update reminder job -> update service.
#   Rollback       : validate all resources -> verify image -> update reminder
#                    job and service (NO migration, NO seed).
#
# INPUT (environment variables)
#   PROJECT_ID, REGION, IMAGE_TAG   required (IMAGE_TAG = full 40-char commit SHA)
#   SERVICE_NAME, MIGRATE_JOB_NAME, REMINDER_JOB_NAME, SMTP_SECRET_NAME optional
#                                   (s96ba5182, s96ba5182-migrate, s96ba5182-reminder,
#                                    s96ba5182-app-secret-3)
#   ROLLBACK                        true | false (default false)
#   RESET_ADMIN_PASSWORD            true | false (default false). ONE-SHOT admin password
#                                   rotation for this release only (see below)
#   GITHUB_ENV                      when set, SERVICE_URL / DEPLOYED_IMAGE are
#                                   appended so later workflow steps can use them
#
# ⭐ IMPORTANT
#   - If the migration job fails, `set -e` stops the script BEFORE the service is
#     updated, so a broken migration never reaches users.
#   - The image is resolved to an immutable @sha256 digest so the job and the
#     service run exactly the same image.
#   - Production seeding is create-if-missing (Admin, Clinic Settings, Services).
#     ADMIN_PASSWORD_RESET is therefore forced to false on the job before every
#     run and only set to true as a per-execution override when RESET_ADMIN_PASSWORD
#     =true. It is never persisted, so it cannot stay enabled for later releases.
#   - Offline test: deploy/tests/test_release_stub.sh
#
# REFERENCES
#   - gcloud run jobs update/execute : https://cloud.google.com/sdk/gcloud/reference/run/jobs
#   - gcloud run services update     : https://cloud.google.com/sdk/gcloud/reference/run/services/update
#   - update-traffic (--to-latest)   : https://cloud.google.com/sdk/gcloud/reference/run/services/update-traffic
#   - Artifact Registry images       : https://cloud.google.com/sdk/gcloud/reference/artifacts/docker/images/describe
#
# ⭐ CHANGE ME — groups using another tech stack must review:
#   # CHANGE ME: default SERVICE_NAME / MIGRATE_JOB_NAME and the image path
#   #            `s96ba5182/toktickit` (Artifact Registry repo / image name)
#   # CHANGE ME: how the migration is run (the Cloud Run job is created by
#   #            deploy/deploy.sh step 10 — change the command there)
# ==============================================================================
set -euo pipefail

# ------------------------------------------------------------------------------
# 1. Read and validate inputs (fail before any GCP call)
# ------------------------------------------------------------------------------
: "${PROJECT_ID:?Required}" "${REGION:?Required}" "${IMAGE_TAG:?Required}"
# CHANGE ME: default resource names.
SERVICE_NAME="${SERVICE_NAME:-s96ba5182}"
MIGRATE_JOB_NAME="${MIGRATE_JOB_NAME:-s96ba5182-migrate}"
REMINDER_JOB_NAME="${REMINDER_JOB_NAME:-s96ba5182-reminder}"
SMTP_SECRET_NAME="${SMTP_SECRET_NAME:-s96ba5182-app-secret-3}"
SCHEDULER_JOB_NAME="${SCHEDULER_JOB_NAME:-s96ba5182-reminder-schedule}"
ROLLBACK="${ROLLBACK:-false}"
RESET_ADMIN_PASSWORD="${RESET_ADMIN_PASSWORD:-false}"
[[ "$IMAGE_TAG" =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid image tag.' >&2; exit 1; }
[[ "$ROLLBACK" == true || "$ROLLBACK" == false ]] || { echo 'Invalid rollback mode.' >&2; exit 1; }
[[ "$RESET_ADMIN_PASSWORD" == true || "$RESET_ADMIN_PASSWORD" == false ]] || { echo 'Invalid RESET_ADMIN_PASSWORD (use true or false).' >&2; exit 1; }

# ------------------------------------------------------------------------------
# 2. Validate every required notification resource before starting the release.
#    These checks must not be downgraded to warnings: the API and reminder Job
#    are released as one versioned unit.
# ------------------------------------------------------------------------------
gcloud run jobs describe "$REMINDER_JOB_NAME" --project="$PROJECT_ID" --region="$REGION" --format='value(metadata.name)' >/dev/null \
  || { echo "ERROR: Required Reminder Job '$REMINDER_JOB_NAME' is missing or inaccessible; release aborted." >&2; exit 1; }
SCHEDULER_URI="https://run.googleapis.com/v2/projects/${PROJECT_ID}/locations/${REGION}/jobs/${REMINDER_JOB_NAME}:run"
SCHEDULER_STATE="$(gcloud scheduler jobs describe "$SCHEDULER_JOB_NAME" --project="$PROJECT_ID" --location="$REGION" --format='value(state)')" \
  || { echo "ERROR: Required Scheduler job '$SCHEDULER_JOB_NAME' is missing or inaccessible; release aborted." >&2; exit 1; }
SCHEDULER_TARGET_URI="$(gcloud scheduler jobs describe "$SCHEDULER_JOB_NAME" --project="$PROJECT_ID" --location="$REGION" --format='value(httpTarget.uri)')" \
  || { echo "ERROR: Cannot inspect target of required Scheduler job '$SCHEDULER_JOB_NAME'; release aborted." >&2; exit 1; }
[[ "$SCHEDULER_STATE" == ENABLED && "$SCHEDULER_TARGET_URI" == "$SCHEDULER_URI" ]] \
  || { echo "ERROR: Required Scheduler job '$SCHEDULER_JOB_NAME' must be enabled and target '$SCHEDULER_URI'; release aborted." >&2; exit 1; }
gcloud secrets describe "$SMTP_SECRET_NAME" --project="$PROJECT_ID" --format='value(name)' >/dev/null \
  || { echo "ERROR: Required SMTP secret '$SMTP_SECRET_NAME' is missing or inaccessible; release aborted." >&2; exit 1; }
SMTP_SECRET_VERSION="$(gcloud secrets versions list "$SMTP_SECRET_NAME" --project="$PROJECT_ID" --filter='state=ENABLED' --format='value(name)')" \
  || { echo "ERROR: Cannot inspect enabled versions of required SMTP secret '$SMTP_SECRET_NAME'; release aborted." >&2; exit 1; }
[[ -n "$SMTP_SECRET_VERSION" ]] \
  || { echo "ERROR: Required SMTP secret '$SMTP_SECRET_NAME' has no enabled version; release aborted." >&2; exit 1; }

# ------------------------------------------------------------------------------
# 3. Find the image and pin it by digest
#    CHANGE ME: `s96ba5182/toktickit` = <Artifact Registry repo>/<image name>.
# ------------------------------------------------------------------------------
IMAGE="$REGION-docker.pkg.dev/$PROJECT_ID/s96ba5182/s96ba5182:$IMAGE_TAG"
# Resolve to a digest so the job and service run the exact same immutable image.
DIGEST_IMAGE="$(gcloud artifacts docker images describe "$IMAGE" --project="$PROJECT_ID" --format='value(image_summary.fully_qualified_digest)')"
[[ "$DIGEST_IMAGE" == "$REGION-docker.pkg.dev/$PROJECT_ID/s96ba5182/s96ba5182@sha256:"* ]] || { echo 'Image digest not found.' >&2; exit 1; }

# ------------------------------------------------------------------------------
# 4. Database migration (normal release only; `--wait` blocks until it finishes)
#    ⭐ IMPORTANT: a failure here aborts the release (set -e) — service untouched.
# ------------------------------------------------------------------------------
if [[ "$ROLLBACK" == false ]]; then
  # Always clear ADMIN_PASSWORD_RESET on the job (scrubs a value left by hand), then
  # enable it for this single execution only when a rotation was requested.
  gcloud run jobs update "$MIGRATE_JOB_NAME" --image="$DIGEST_IMAGE" --update-env-vars="ADMIN_PASSWORD_RESET=false" --project="$PROJECT_ID" --region="$REGION" --quiet
  gcloud run jobs execute "$MIGRATE_JOB_NAME" --wait --update-env-vars="ADMIN_PASSWORD_RESET=${RESET_ADMIN_PASSWORD}" --project="$PROJECT_ID" --region="$REGION" --quiet
else
  echo 'Rollback: reuse existing image; skip tests, build, migration and seed.'
fi

# ------------------------------------------------------------------------------
# 5. Update the required reminder worker to the same immutable image digest.
#    A failure aborts before the main service is changed.
# ------------------------------------------------------------------------------
gcloud run jobs update "$REMINDER_JOB_NAME" --image="$DIGEST_IMAGE" --project="$PROJECT_ID" --region="$REGION" --quiet
UPDATED_REMINDER_IMAGE="$(gcloud run jobs describe "$REMINDER_JOB_NAME" --project="$PROJECT_ID" --region="$REGION" --format='value(template.template.containers[0].image)')" \
  || { echo "ERROR: Could not verify the updated Reminder Job '$REMINDER_JOB_NAME'; release aborted." >&2; exit 1; }
[[ "$UPDATED_REMINDER_IMAGE" == "$DIGEST_IMAGE" ]] \
  || { echo "ERROR: Reminder Job '$REMINDER_JOB_NAME' is not running the release image; release aborted." >&2; exit 1; }

# ------------------------------------------------------------------------------
# 6. Point the Cloud Run service at the image and send it 100% of traffic
# ------------------------------------------------------------------------------
gcloud run services update "$SERVICE_NAME" --image="$DIGEST_IMAGE" --project="$PROJECT_ID" --region="$REGION" --quiet
# Restore 100% traffic to the new latest revision even if it was previously pinned.
gcloud run services update-traffic "$SERVICE_NAME" --to-latest --project="$PROJECT_ID" --region="$REGION" --quiet

# ------------------------------------------------------------------------------
# 7. Report the URL (and hand it to the next workflow steps via GITHUB_ENV)
# ------------------------------------------------------------------------------
SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" --project="$PROJECT_ID" --region="$REGION" --format='value(status.url)')"
echo "Service URL: $SERVICE_URL"
if [[ -n "${GITHUB_ENV:-}" ]]; then
  printf 'SERVICE_URL=%s\nDEPLOYED_IMAGE=%s\n' "$SERVICE_URL" "$DIGEST_IMAGE" >> "$GITHUB_ENV"
fi
