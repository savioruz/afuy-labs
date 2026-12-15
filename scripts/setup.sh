#!/bin/sh
# Afuy Webkit setup (Bun). Safe to re-run.
#   sh scripts/setup.sh
# 1. clone the pinned Lemo-Opuscar bundle if missing
# 2. install app dependencies with Bun
# 3. install the bundle's Node packages, Python audio tier and headless Chrome
# 4. create .env from the example
set -e
cd "$(dirname "$0")/.."
LIB=vendor/lemo-opuscar
# Repository and verified commit live in scripts/lemo.env, so a bump edits only that file.
. ./scripts/lemo.env
REPO=${LEMO_REPO:-$REPO}

if [ ! -d "$LIB/.git" ]; then
  mkdir -p vendor
  git clone --filter=blob:none --sparse "$REPO" "$LIB"
  git -C "$LIB" sparse-checkout set --no-cone '/*' '!/styles/*/demo/' '!/styleboard/' '!/docs/readme/' '!/docs/cover.jpg'
  git -C "$LIB" checkout --detach "$PIN"
else
  echo "bundle already at $LIB"
  if [ "$(git -C "$LIB" remote get-url origin)" != "$REPO" ]; then
    git -C "$LIB" remote set-url origin "$REPO"
    echo "bundle origin set to $REPO"
  fi
  # A bumped PIN: move the bundle to it. A bundle with local edits stops here instead of losing them.
  if [ "$(git -C "$LIB" rev-parse HEAD)" != "$PIN" ]; then
    git -C "$LIB" fetch --quiet origin
    git -C "$LIB" checkout --detach "$PIN"
    echo "bundle moved to $PIN"
  fi
fi
echo "bundle commit: $(git -C "$LIB" rev-parse --short HEAD)"
if [ "$(git -C "$LIB" rev-parse HEAD)" != "$PIN" ]; then
  echo "! bundle is not at the verified pin $PIN; a job records the commit it actually used"
fi
bun install
[ -f .env ] || { cp .env.example .env; echo "created .env"; }

# Upstream tools: npm packages, Python core tier, chromium-headless-shell.
# Run it from inside the bundle so the venv and browser land in this pinned copy,
# not in the upstream default (~/lemo-opuscar).
(cd "$LIB" && sh plugin/skills/lemo-opuscar/scripts/setup.sh deps)

cat <<'MSG'

Setup selesai.
  bun run dev        # web
  bun run worker     # worker, terminal kedua
Buka http://127.0.0.1:5173 — halaman pertama membuat akun tunggal.
MSG
