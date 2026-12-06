#!/usr/bin/env bash
# Collects the evidence for Deliverable 2 on a machine that HAS Prisma engines + PostgreSQL 16.
# Usage:  DATABASE_URL=postgresql://user:pass@localhost:5432/appointly_test bash scripts/collect-deliverable-2-evidence.sh
# Never point DATABASE_URL at a database you care about: the tests create and delete rows.
set -u
OUT="docs/evidence/deliverable-2/team-run-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
COMMIT=$(git rev-parse HEAD)
{ echo "commit: $COMMIT"; echo "branch: $(git rev-parse --abbrev-ref HEAD)"; echo "date:   $(date -Iseconds)"; echo "node:   $(node -v)"; echo "psql:   $(psql --version 2>&1)"; } | tee "$OUT/00-environment.txt"
run() { local name="$1"; shift; echo "== $name: $*" | tee -a "$OUT/summary.txt"; ( "$@" ) >"$OUT/$name.txt" 2>&1; local rc=$?; echo "   exit code: $rc" | tee -a "$OUT/summary.txt"; tail -n 8 "$OUT/$name.txt" | sed 's/^/   | /' | tee -a "$OUT/summary.txt"; }
cd server
run 01-prisma-generate    npx prisma generate
run 02-migrate-deploy     npx prisma migrate deploy
run 03-seed               npx tsx prisma/seed.ts
run 04-lint-typecheck     npm run lint
run 05-sql-gist           psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sprint-2/sql/gist-exclusion.sql
run 06-unit-sprint-2-3    npx vitest run tests/sprint-2/unit tests/sprint-3/unit --reporter=verbose
run 07-integration-sprint-2 npx vitest run tests/sprint-2/integration --reporter=verbose
run 08-regression-all     npx vitest run --reporter=verbose
run 09-build              npm run build
cd ..
echo "Evidence written to $OUT  (commit $COMMIT)"
echo "FAILED or SKIPPED tests must be listed in the deliverable, not hidden."
