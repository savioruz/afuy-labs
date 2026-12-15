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
PIN=439b98af08b04400f8fd8a8dd19cd773c0c96532   # verified bundle commit; update only after one test render

if [ ! -d "$LIB/.git" ]; then
  mkdir -p vendor
  git clone --filter=blob:none --sparse https://github.com/lemomo-ai/lemo-opuscar.git "$LIB"
  git -C "$LIB" sparse-checkout set --no-cone '/*' '!/styles/*/demo/' '!/styleboard/' '!/docs/readme/' '!/docs/cover.jpg'
  git -C "$LIB" checkout --detach "$PIN"
else
  echo "bundle already at $LIB"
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
