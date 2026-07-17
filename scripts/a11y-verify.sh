#!/usr/bin/env bash
set -euo pipefail
URL="${1:?usage: a11y-verify.sh <url>}"
npx --yes @axe-core/cli "$URL" --tags wcag2a,wcag2aa,wcag22aa --exit
