#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
cd "$ROOT_DIR"

echo "============================================================"
echo "  hyperGames Studio — Instalador para Termux / Linux"
echo "============================================================"

if [ -n "${TERMUX_VERSION:-}" ] || [[ "${PREFIX:-}" == *"/com.termux/"* ]]; then
  echo "[1/4] Entorno Termux detectado."
  if ! command -v node >/dev/null 2>&1; then
    echo "Instalando Node.js en Termux..."
    pkg update -y && pkg install -y nodejs
  fi
  if ! command -v tar >/dev/null 2>&1; then
    pkg install -y tar gzip
  fi
else
  echo "[1/4] Entorno Linux/macOS detectado."
  command -v node >/dev/null 2>&1 || {
    echo "ERROR: Node.js >= 20 es obligatorio." >&2
    exit 1
  }
fi

echo "[2/4] Node.js: $(node -v) | npm: $(npm -v)"

echo "[3/4] Instalando dependencias de producción (sin devDependencies)..."
npm install --omit=dev --no-audit --no-fund

if [ ! -f "$ROOT_DIR/.env" ] && [ -f "$ROOT_DIR/.env.example" ]; then
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
fi

echo "[4/4] Comprobando motor Godot (opcional para verificación headless local)..."
if command -v godot >/dev/null 2>&1 || command -v godot4 >/dev/null 2>&1; then
  echo "  Godot detectado: $(command -v godot || command -v godot4)"
else
  echo "  Aviso: no se detectó binario 'godot' en PATH."
  echo "  El estudio funcionará igualmente con auditoría estática GDScript 2.0 + descarga ZIP."
  echo "  Si quieres verificación headless real, instala Godot 4 y exporta HIPERGAMES_GODOT_BIN."
fi

chmod +x "$ROOT_DIR/start-termux.sh"

echo ""
echo "Instalación completada."
echo "Inicia el estudio completo (Frontend + API) con:"
echo "  bash start-termux.sh"
echo ""
