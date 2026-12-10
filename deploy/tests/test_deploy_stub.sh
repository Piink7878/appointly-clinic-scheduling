#!/usr/bin/env bash
# Offline tests for deploy/deploy.sh (fake gcloud, docker, and git; no GCP access).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/dry-bin"
for executable in gcloud docker; do
  printf '%s\n' '#!/usr/bin/env bash' 'echo "Unexpected cloud/build call" >&2; exit 99' > "$tmp/dry-bin/$executable"
  chmod +x "$tmp/dry-bin/$executable"
done
PATH="$tmp/dry-bin:$PATH" DRY_RUN=1 bash "$ROOT/deploy/deploy.sh" > "$tmp/plan"
grep -q '\[DRY_RUN\]' "$tmp/plan"
if grep -E '^\[DRY_RUN\].*(services enable|sql instances create|add-iam-policy-binding|secrets create)' "$tmp/plan"; then
  echo 'Forbidden infrastructure command in plan' >&2; exit 1
fi
grep -q 'docker build' "$tmp/plan"
grep -q 'run jobs update' "$tmp/plan"
grep -q 'run jobs update s96ba5182-reminder' "$tmp/plan"
grep -q 'scheduler jobs update http s96ba5182-reminder-schedule' "$tmp/plan"
grep -q 'run services update' "$tmp/plan"
echo 'PASS update-only dry-run includes the pre-provisioned reminder resources'

mkdir -p "$tmp/live-bin"
cat > "$tmp/live-bin/git" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  'branch --show-current') echo 'main' ;;
  'rev-parse HEAD') echo '1111111111111111111111111111111111111111' ;;
  *) exit 99 ;;
esac
STUB
cat > "$tmp/live-bin/gcloud" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$CALL_LOG"
case "$*" in
  'run jobs describe s96ba5182-reminder '*)
    [[ "${MISSING_REMINDER_JOB:-false}" != true ]] || exit 1
    if [[ "$*" == *'format=value(template.template.containers[0].image)'* ]]; then
      if [[ "${FAIL_AT:-}" == reminder_readback ]]; then
        echo 'asia-southeast1-docker.pkg.dev/cpe-se-course-2026/s96ba5182/s96ba5182:old'
      else
        echo 'asia-southeast1-docker.pkg.dev/cpe-se-course-2026/s96ba5182/s96ba5182@sha256:abcdef'
      fi
    fi ;;
  'scheduler jobs describe s96ba5182-reminder-schedule '*)
    [[ "${MISSING_SCHEDULER_JOB:-false}" != true ]] || exit 1
    if [[ "$*" == *'value(state)'* ]]; then
      [[ "${DISABLED_SCHEDULER:-false}" != true ]] && echo 'ENABLED' || echo 'PAUSED'
    elif [[ "$*" == *'value(httpTarget.uri)'* ]]; then
      if [[ "${WRONG_SCHEDULER_TARGET:-false}" == true ]]; then
        echo 'https://run.googleapis.com/v2/projects/cpe-se-course-2026/locations/asia-southeast1/jobs/old-reminder:run'
      else
        echo 'https://run.googleapis.com/v2/projects/cpe-se-course-2026/locations/asia-southeast1/jobs/s96ba5182-reminder:run'
      fi
    fi ;;
  'secrets describe s96ba5182-app-secret-3 '*)
    [[ "${MISSING_SMTP_SECRET:-false}" != true ]] || exit 1 ;;
  'secrets versions list s96ba5182-app-secret-3 '*)
    [[ "${MISSING_SMTP_VERSION:-false}" != true ]] || exit 1
    echo 'projects/cpe-se-course-2026/secrets/s96ba5182-app-secret-3/versions/1' ;;
  'artifacts docker images describe '*)
    echo 'asia-southeast1-docker.pkg.dev/cpe-se-course-2026/s96ba5182/s96ba5182@sha256:abcdef' ;;
  'run services describe '*)
    echo 'https://service.example.test' ;;
  'run jobs update s96ba5182-reminder '*)
    [[ "${FAIL_AT:-}" != reminder_update ]] || exit 1 ;;
  'scheduler jobs update http s96ba5182-reminder-schedule '*)
    [[ "${FAIL_AT:-}" != scheduler_update ]] || exit 1 ;;
esac
STUB
cat > "$tmp/live-bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "docker $*" >> "$CALL_LOG"
STUB
chmod +x "$tmp/live-bin/git" "$tmp/live-bin/gcloud" "$tmp/live-bin/docker"

export PROJECT_ID=cpe-se-course-2026
export REGION=asia-southeast1
export IMAGE_TAG=1111111111111111111111111111111111111111
export DRY_RUN=0
export CALL_LOG="$tmp/live-calls"
export PATH="$tmp/live-bin:$PATH"

run_live_deploy() {
  : > "$CALL_LOG"
  env "$@" bash "$ROOT/deploy/deploy.sh" > "$tmp/live-output" 2>&1
}

run_live_deploy
grep -q 'run jobs update s96ba5182-reminder ' "$CALL_LOG"
grep -q 'scheduler jobs update http s96ba5182-reminder-schedule ' "$CALL_LOG"
grep -q 'run services update s96ba5182 ' "$CALL_LOG"
echo 'PASS live-stub deployment updates the reminder job when all resources exist'

for unavailable in reminder-job scheduler-job scheduler-disabled scheduler-target smtp-secret smtp-version; do
  case "$unavailable" in
    reminder-job) if run_live_deploy MISSING_REMINDER_JOB=true; then echo 'Missing Reminder Job did not fail deployment' >&2; exit 1; fi ;;
    scheduler-job) if run_live_deploy MISSING_SCHEDULER_JOB=true; then echo 'Missing Scheduler job did not fail deployment' >&2; exit 1; fi ;;
    scheduler-disabled) if run_live_deploy DISABLED_SCHEDULER=true; then echo 'Disabled Scheduler job did not fail deployment' >&2; exit 1; fi ;;
    scheduler-target) if run_live_deploy WRONG_SCHEDULER_TARGET=true; then echo 'Wrong Scheduler target did not fail deployment' >&2; exit 1; fi ;;
    smtp-secret) if run_live_deploy MISSING_SMTP_SECRET=true; then echo 'Missing SMTP secret did not fail deployment' >&2; exit 1; fi ;;
    smtp-version) if run_live_deploy MISSING_SMTP_VERSION=true; then echo 'Missing SMTP version did not fail deployment' >&2; exit 1; fi ;;
  esac
  if grep -q 'docker build\|run jobs execute\|run jobs update s96ba5182-reminder \|scheduler jobs update http s96ba5182-reminder-schedule \|run services update s96ba5182 ' "$CALL_LOG"; then
    echo "Deployment progressed after missing required resource: $unavailable" >&2; exit 1
  fi
  grep -q 'ERROR: Required\|ERROR: Cannot inspect' "$tmp/live-output"
  echo "PASS missing $unavailable aborts before build and deployment changes"
done

for failure in reminder_update reminder_readback scheduler_update; do
  if run_live_deploy FAIL_AT="$failure"; then
    echo "$failure failure did not fail deployment" >&2; exit 1
  fi
  if grep -q 'run services update s96ba5182 ' "$CALL_LOG"; then
    echo "Main service updated after $failure failed" >&2; exit 1
  fi
  echo "PASS $failure failure blocks the main service deployment"
done
