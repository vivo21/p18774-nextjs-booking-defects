#!/usr/bin/env bash
# 一键判分：仓库根执行。初始 workspace 期望 11 failed / 21 passed；
# 打上 solution/fix.patch 或 alt/fix.patch 后期望 32 passed。
set -uo pipefail
cd "$(dirname "$0")/.."
npx vitest run --reporter=verbose
echo "exit=$?"
