#!/usr/bin/env bash
# ==============================================================================
# Offline test for deploy/release.sh (fake `gcloud`, no GCP access, no cost)
# ==============================================================================
# WHAT THIS TEST CHECKS
#   1. normal release : image resolved to @sha256 digest, migration awaited
#                       (`--wait`), service updated, SERVICE_URL exported
#   2. any required reminder resource missing: release aborts before migration/service
#   3. rollback       : service updated, migration job NOT touched
#   4. image / migration / reminder update failure: service is NOT updated
#   5. invalid tag    : rejected before any gcloud call
#   6. admin password rotation is ONE-SHOT: the job is always reset to
#      ADMIN_PASSWORD_RESET=false; `true` is only a per-execution override
# HOW TO RUN (repo root, needs bash):  bash deploy/tests/test_release_stub.sh
#   Prints `PASS ...` lines; any failure exits non-zero. CI runs it too.
# ⭐ CHANGE ME: if you rename the image path `s96ba5182/toktickit` or the job /
#    service names in deploy/release.sh, update the stub strings below.
# ==============================================================================
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TASK_TMP="$(mktemp -d)"
trap 'rm -rf "$TASK_TMP"' EXIT
export PROJECT_ID=release-test REGION=asia-southeast1
export IMAGE_TAG=1111111111111111111111111111111111111111
export CALL_LOG="$TASK_TMP/calls" GITHUB_ENV="$TASK_TMP/env"
export PATH="$TASK_TMP:$PATH"
cat > "$TASK_TMP/gcloud" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$CALL_LOG"
case "$*" in
  'artifacts docker images describe '*)
    [[ "${FAIL_AT:-}" != image ]] || exit 1
    echo 'asia-southeast1-docker.pkg.dev/release-test/s96ba5182/s96ba5182@sha256:abcdef' ;;
  'run jobs describe s96ba5182-reminder '*)
    if [[ "$*" == *'template.template.containers[0].image'* ]]; then
      if [[ "${FAIL_AT:-}" == reminder_readback ]]; then
        echo 'asia-southeast1-docker.pkg.dev/release-test/s96ba5182/s96ba5182@sha256:old'
      else
        echo 'asia-southeast1-docker.pkg.dev/release-test/s96ba5182/s96ba5182@sha256:abcdef'
      fi
    else
      [[ "${MISSING_REMINDER_JOB:-false}" != true ]] || exit 1
      echo 's96ba5182-reminder'
    fi ;;
  'scheduler jobs describe s96ba5182-reminder-schedule '*)
    [[ "${MISSING_SCHEDULER_JOB:-false}" != true ]] || exit 1
    if [[ "$*" == *'value(state)'* ]]; then
      [[ "${DISABLED_SCHEDULER:-false}" != true ]] && echo 'ENABLED' || echo 'PAUSED'
    elif [[ "$*" == *'value(httpTarget.uri)'* ]]; then
      if [[ "${WRONG_SCHEDULER_TARGET:-false}" == true ]]; then
        echo 'https://run.googleapis.com/v2/projects/release-test/locations/asia-southeast1/jobs/old-reminder:run'
      else
        echo 'https://run.googleapis.com/v2/projects/release-test/locations/asia-southeast1/jobs/s96ba5182-reminder:run'
      fi
    fi ;;
  'secrets describe s96ba5182-app-secret-3 '*)
    [[ "${MISSING_SMTP_SECRET:-false}" != true ]] || exit 1
    echo 's96ba5182-app-secret-3' ;;
  'secrets versions list s96ba5182-app-secret-3 '*)
    [[ "${MISSING_SMTP_VERSION:-false}" != true ]] || exit 1
    echo 'projects/release-test/secrets/s96ba5182-app-secret-3/versions/1' ;;
  'run jobs update s96ba5182-reminder '*)
    [[ "${FAIL_AT:-}" != reminder_update ]] || exit 1 ;;
  'run jobs execute '*) [[ "${FAIL_AT:-}" != migration ]] || exit 1 ;;
  'run services describe '*) echo 'https://demo.example.test' ;;
esac
STUB
chmod +x "$TASK_TMP/gcloud"
export ROLLBACK=false
bash "$ROOT/deploy/release.sh"
grep -q 'run jobs execute .*--wait' "$CALL_LOG"
grep -q 'run jobs update s96ba5182-reminder .*@sha256:abcdef' "$CALL_LOG"
grep -q 'run services update .*@sha256:abcdef' "$CALL_LOG"
grep -q 'SERVICE_URL=https://demo.example.test' "$GITHUB_ENV"
grep -q 'scheduler jobs describe s96ba5182-reminder-schedule' "$CALL_LOG"
echo 'PASS normal release validates resources, uses digest, and waits for migration'

for unavailable in reminder-job scheduler-job scheduler-disabled scheduler-target smtp-secret smtp-version; do
  : > "$CALL_LOG"
  case "$unavailable" in
   reminder-job) if env MISSING_REMINDER_JOB=true bash "$ROOT/deploy/release.sh" > "$TASK_TMP/missing-resource.log" 2>&1; then exit 1; fi ;;
   scheduler-job) if env MISSING_SCHEDULER_JOB=true bash "$ROOT/deploy/release.sh" > "$TASK_TMP/missing-resource.log" 2>&1; then exit 1; fi ;;
   scheduler-disabled) if env DISABLED_SCHEDULER=true bash "$ROOT/deploy/release.sh" > "$TASK_TMP/missing-resource.log" 2>&1; then exit 1; fi ;;
   scheduler-target) if env WRONG_SCHEDULER_TARGET=true bash "$ROOT/deploy/release.sh" > "$TASK_TMP/missing-resource.log" 2>&1; then exit 1; fi ;;
   smtp-secret) if env MISSING_SMTP_SECRET=true bash "$ROOT/deploy/release.sh" > "$TASK_TMP/missing-resource.log" 2>&1; then exit 1; fi ;;
   smtp-version) if env MISSING_SMTP_VERSION=true bash "$ROOT/deploy/release.sh" > "$TASK_TMP/missing-resource.log" 2>&1; then exit 1; fi ;;
  esac
 if grep -q 'artifacts docker images describe\|run jobs execute\|run jobs update s96ba5182-reminder\|run services update' "$CALL_LOG"; then
   echo "Release progressed after missing required resource: $unavailable" >&2; exit 1
  fi
 grep -q 'ERROR: Required\|ERROR: Cannot inspect' "$TASK_TMP/missing-resource.log"
 echo "PASS missing $unavailable aborts before release mutations"
done

: > "$CALL_LOG"
if FAIL_AT=reminder_update bash "$ROOT/deploy/release.sh" > "$TASK_TMP/reminder-update-failure.log" 2>&1; then
 echo 'Reminder update failure did not fail the release' >&2; exit 1
fi
if grep -q 'run services update' "$CALL_LOG"; then
 echo 'Service updated after reminder Job update failed' >&2; exit 1
fi
echo 'PASS reminder update failure blocks the main service release'

: > "$CALL_LOG"
if FAIL_AT=reminder_readback bash "$ROOT/deploy/release.sh" > "$TASK_TMP/reminder-readback-failure.log" 2>&1; then
 echo 'Outdated Reminder Job image did not fail the release' >&2; exit 1
fi
if grep -q 'run services update' "$CALL_LOG"; then
 echo 'Service updated while the Reminder Job image was outdated' >&2; exit 1
fi
echo 'PASS outdated Reminder Job image blocks the main service release'

# Default release: rotation OFF on the job and on the execution.
grep -q 'run jobs update .*--update-env-vars=ADMIN_PASSWORD_RESET=false' "$CALL_LOG"
grep -q 'run jobs execute .*--update-env-vars=ADMIN_PASSWORD_RESET=false' "$CALL_LOG"
if grep -q 'ADMIN_PASSWORD_RESET=true' "$CALL_LOG"; then echo 'Rotation enabled by default' >&2; exit 1; fi
echo 'PASS admin password rotation is off by default'

# Requested rotation: only the execution gets true; the job itself is still reset to false.
: > "$CALL_LOG"
RESET_ADMIN_PASSWORD=true bash "$ROOT/deploy/release.sh"
grep -q 'run jobs update .*--update-env-vars=ADMIN_PASSWORD_RESET=false' "$CALL_LOG"
grep -q 'run jobs execute .*--update-env-vars=ADMIN_PASSWORD_RESET=true' "$CALL_LOG"
if grep 'run jobs update' "$CALL_LOG" | grep -q 'ADMIN_PASSWORD_RESET=true'; then
  echo 'Rotation flag was stored on the job' >&2; exit 1
fi
echo 'PASS admin password rotation is a one-shot execution override'

: > "$CALL_LOG"
if RESET_ADMIN_PASSWORD=yes bash "$ROOT/deploy/release.sh"; then echo 'Accepted invalid RESET_ADMIN_PASSWORD' >&2; exit 1; fi
test ! -s "$CALL_LOG"
echo 'PASS invalid RESET_ADMIN_PASSWORD rejected before GCP calls'

: > "$CALL_LOG"
export ROLLBACK=true
bash "$ROOT/deploy/release.sh"
if grep -q 'run jobs update s96ba5182-migrate\|run jobs execute' "$CALL_LOG"; then echo 'Rollback ran migration' >&2; exit 1; fi
grep -q 'run jobs update s96ba5182-reminder .*@sha256:abcdef' "$CALL_LOG"
grep -q 'run services update ' "$CALL_LOG"
echo 'PASS rollback reuses image without touching migration job'

for failure in image migration; do
  : > "$CALL_LOG"
  if ROLLBACK=false FAIL_AT="$failure" bash "$ROOT/deploy/release.sh"; then
    echo "Expected $failure failure" >&2; exit 1
  fi
  if grep -q 'run services update' "$CALL_LOG"; then
    echo "Service changed after $failure failure" >&2; exit 1
  fi
  echo "PASS $failure failure blocks service update"
done

: > "$CALL_LOG"
if IMAGE_TAG='invalid;tag' bash "$ROOT/deploy/release.sh"; then exit 1; fi
test ! -s "$CALL_LOG"
echo 'PASS invalid tag rejected before GCP calls'
