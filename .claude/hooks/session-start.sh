#!/bin/bash
# =====================================================================
# MOE · SessionStart hook (Claude Code en la web)
# ---------------------------------------------------------------------
# El contenedor efímero a veces revive en un snapshot viejo del repo.
# Este hook devuelve el clon local a la última versión publicada en
# origin/main antes de empezar la sesión, SIN pisar trabajo sin guardar,
# y deja las dependencias acordes al código sincronizado.
# =====================================================================
set -euo pipefail

# Solo aplica en el entorno remoto (Claude Code en la web).
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

if git rev-parse --git-dir > /dev/null 2>&1; then
  git fetch origin main --quiet || true

  # Solo re-sincroniza si NO hay cambios sin guardar (para no perder trabajo a medias).
  if git diff --quiet && git diff --cached --quiet; then
    git checkout main --quiet 2>/dev/null || true
    git reset --hard origin/main -q || true
    echo "[session-start] Clon sincronizado con origin/main ($(git rev-parse --short HEAD))."
  else
    echo "[session-start] Hay cambios sin guardar; omito el sync para no perderlos." >&2
  fi
fi

# Dependencias acordes al código (best-effort, no bloquea la sesión).
npm install --no-audit --no-fund || echo "[session-start] npm install falló; revísalo manualmente." >&2

exit 0
