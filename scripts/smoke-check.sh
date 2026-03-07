#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

required_files=(
  "index.html"
  "login.html"
  "auth-callback.html"
  "order.html"
  "checkout.html"
  "report.html"
  "support.html"
  "admin.html"
  "policy/terms.html"
  "policy/privacy.html"
  "policy/refund.html"
  "assets/styles.css"
  "assets/app.js"
  "assets/oauth-config.js"
  "assets/oauth-config.example.js"
  "server/mock-api.js"
  "server/app-server.js"
)

for f in "${required_files[@]}"; do
  if [[ ! -f "$f" ]]; then
    echo "[FAIL] missing file: $f"
    exit 1
  fi
done

node --check assets/app.js >/dev/null
node --check server/mock-api.js >/dev/null
node --check server/app-server.js >/dev/null

echo "[PASS] smoke-check completed"
