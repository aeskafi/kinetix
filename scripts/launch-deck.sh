#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/home/deck/Projects/multi-platform/kinetix"
ICON_PATH="$PROJECT_DIR/resources/icon.png"
LOG_FILE="/tmp/kinetix-launch.log"

# Ensure Linuxbrew, local bin, and standard paths are available when launched from KDE Desktop
export PATH="/home/linuxbrew/.linuxbrew/bin:/home/linuxbrew/.linuxbrew/sbin:$HOME/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/bin:/bin:$PATH"
export FONTCONFIG_PATH="$PROJECT_DIR/resources"
export FONTCONFIG_FILE="$PROJECT_DIR/resources/fonts.conf"

cd "$PROJECT_DIR"

exec > >(tee "$LOG_FILE") 2>&1
echo "=========================================================="
echo "[Kinetix] Launch started at $(date '+%Y-%m-%d %H:%M:%S')"
echo "=========================================================="

if command -v notify-send >/dev/null 2>&1; then
  notify-send -i "$ICON_PATH" -a "Kinetix" -t 2500 \
    "Kinetix Media Manager" "Building latest version (~3s) and launching..." || true
fi

echo "[Kinetix] Verifying embedded aria2c & Electron runtime binaries..."
node "$PROJECT_DIR/scripts/fetch-aria2.js"

echo "[Kinetix] Building latest React renderer & Electron bundle..."
if ! npm run build; then
  echo "[Kinetix] ERROR: Build failed. Check $LOG_FILE"
  if command -v kdialog >/dev/null 2>&1; then
    kdialog --title "Kinetix Build Error" --error "Failed to build Kinetix.\nSee $LOG_FILE for details." || true
  fi
  exit 1
fi

echo "[Kinetix] Build complete. Launching Kinetix..."
exec node "$PROJECT_DIR/scripts/run-electron.cjs"
