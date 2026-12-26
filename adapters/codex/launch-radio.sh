#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
HTML_PATH="$SCRIPT_DIR/../../dist/fm-radio-standalone.html"

if command -v node >/dev/null 2>&1; then
  exec node "$SCRIPT_DIR/launch.cjs" "$@"
fi

if [ ! -f "$HTML_PATH" ]; then
  echo "[!] Node.js not found and standalone HTML is missing: $HTML_PATH" >&2
  exit 1
fi

if command -v open >/dev/null 2>&1; then
  open "$HTML_PATH"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$HTML_PATH" >/dev/null 2>&1 &
else
  echo "[!] Please open $HTML_PATH in your browser." >&2
  exit 1
fi
