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
    [[ "${MISSING_REMINDER_JOB:-false}" != true ]] || exit 1 ;;
  'scheduler jobs describe s96ba5182-reminder-schedule '*)
    [[ "${MISSING_SCHEDULER_JOB:-false}" != true ]] || exit 1 ;;
  'secrets describe s96ba5182-app-secret-3 '*)
    [[ "${MISSING_SMTP_SECRET:-false}" != true ]] || exit 1 ;;
  'secrets versions list s96ba5182-app-secret-3 '*)
    [[ "${MISSING_SMTP_VERSION:-false}" != true ]] || exit 1
    echo 'projects/cpe-se-course-2026/secrets/s96ba5182-app-secret-3/versions/1' ;;
  'artifacts docker images describe '*)
    echo 'asia-southeast1-docker.pkg.dev/cpe-se-course-2026/s96ba5182/s96ba5182@sha256:abcdef' ;;
  'run services describe '*)
    echo 'https://service.example.test' ;;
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
  env "$@" bash "$ROOT/deploy/deploy.sh" > "$tmp/live-output"
}

run_live_deploy
grep -q 'run jobs update s96ba5182-reminder ' "$CALL_LOG"
grep -q 'scheduler jobs update http s96ba5182-reminder-schedule ' "$CALL_LOG"
grep -q 'run services update s96ba5182 ' "$CALL_LOG"
echo 'PASS live-stub deployment updates the reminder job when all resources exist'

for unavailable in reminder-job scheduler-job smtp-secret smtp-version; do
  case "$unavailable" in
    reminder-job) run_live_deploy MISSING_REMINDER_JOB=true ;;
    scheduler-job) run_live_deploy MISSING_SCHEDULER_JOB=true ;;
    smtp-secret) run_live_deploy MISSING_SMTP_SECRET=true ;;
    smtp-version) run_live_deploy MISSING_SMTP_VERSION=true ;;
  esac
  if grep -q 'run jobs update s96ba5182-reminder ' "$CALL_LOG" ||
     grep -q 'scheduler jobs update http s96ba5182-reminder-schedule ' "$CALL_LOG"; then
    echo "Reminder resources were updated despite missing $unavailable" >&2; exit 1
  fi
  grep -q 'run services update s96ba5182 ' "$CALL_LOG"
  grep -q 'WARNING: Reminder worker update skipped' "$tmp/live-output"
  echo "PASS missing $unavailable skips the optional worker and still deploys the main service"
done
