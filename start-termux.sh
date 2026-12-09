#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
cd "$ROOT_DIR"

if [ -f "$ROOT_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

export NODE_ENV=production
export PORT="${PORT:-3000}"
export HIPERGAMES_HOST="${HIPERGAMES_HOST:-127.0.0.1}"

if [ ! -d "$ROOT_DIR/node_modules/express" ]; then
  echo "Dependencias no instaladas. Ejecutando install-termux.sh primero..."
  bash "$ROOT_DIR/install-termux.sh"
fi

if [ ! -f "$ROOT_DIR/server.js" ] || [ ! -d "$ROOT_DIR/dist" ]; then
  echo "ERROR: Faltan server.js o dist/ compilados en este paquete." >&2
  exit 1
fi

URL="http://${HIPERGAMES_HOST}:${PORT}"

echo "============================================================"
echo "  hyperGames Studio listo (Frontend Web + API Backend)"
echo "  Abre en tu navegador: ${URL}"
echo "  API de diagnóstico:    ${URL}/api/diagnostics"
echo "============================================================"
echo ""

if [ "${1:-}" = "--open" ] && command -v termux-open-url >/dev/null 2>&1; then
  (sleep 1.5 && termux-open-url "$URL") &
fi

exec node "$ROOT_DIR/server.js"
