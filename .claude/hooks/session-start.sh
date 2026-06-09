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

  # Reglas de seguridad: SOLO re-sincronizamos si es imposible perder trabajo.
  #  1) El árbol debe estar limpio (sin cambios sin guardar en archivos rastreados).
  #     git reset --hard NO borra archivos sin rastrear, así que esos se conservan igual.
  #  2) El commit local (HEAD) debe estar YA contenido en origin/main; es decir,
  #     no hay commits locales sin subir. Si hubiera alguno, NO tocamos nada.
  if ! (git diff --quiet && git diff --cached --quiet); then
    echo "[session-start] Hay cambios sin guardar; omito el sync para no perderlos." >&2
  elif ! git merge-base --is-ancestor HEAD origin/main 2>/dev/null; then
    echo "[session-start] HEAD local tiene commits que no están en origin/main; omito el sync para no perderlos." >&2
  elif [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]; then
    echo "[session-start] Ya estás en la última versión de origin/main."
  else
    git checkout main --quiet 2>/dev/null || true
    git reset --hard origin/main -q || true
    echo "[session-start] Clon sincronizado con origin/main ($(git rev-parse --short HEAD))."
  fi
fi

# Dependencias acordes al código (best-effort, no bloquea la sesión).
npm install --no-audit --no-fund || echo "[session-start] npm install falló; revísalo manualmente." >&2

exit 0
