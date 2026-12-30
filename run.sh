#!/usr/bin/env bash
# Root verifier entry. It runs the same five files at both promised timezones.
set -uo pipefail
cd "$(dirname "$0")"

NODE_BIN="${NODE_BIN:-node}"
export BOOKING_SMS_SILENT=1

echo "== seed: booking_fix =="
"$NODE_BIN" scripts/seed.mjs
seed_rc=$?
if [ "$seed_rc" -ne 0 ]; then
  echo "seed failed (exit $seed_rc)"
  exit "$seed_rc"
fi

run_one() {
  local zone="$1"
  echo
  echo "== verifier TZ=$zone =="
  TZ="$zone" "$NODE_BIN" node_modules/vitest/vitest.mjs run --reporter=verbose
  return $?
}

run_one "UTC"
utc_rc=$?
run_one "Asia/Shanghai"
shanghai_rc=$?

echo
echo "== summary =="
echo "TZ=UTC exit=$utc_rc"
echo "TZ=Asia/Shanghai exit=$shanghai_rc"

if [ "$utc_rc" -eq 0 ] && [ "$shanghai_rc" -eq 0 ]; then
  exit 0
fi
exit 1
