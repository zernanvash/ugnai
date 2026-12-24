#!/usr/bin/env bash
# Run from the Windows checkout in WSL after stopping the development server.
set -euo pipefail
umask 077
src=$(cd "$(dirname "$0")/.." && pwd -P)
dest="$HOME/Code/UGNAI"
cd "$src"
if [[ ! -d .git || ! -f apps/web/package.json || -e .git/index.lock ]]; then
  echo "Expected the main UGN.AI checkout with no active Git operation." >&2
  exit 1
fi
if [[ -e "$dest" || -L "$dest" ]]; then
  echo "Refusing to overwrite $dest" >&2
  exit 1
fi
for tool in git tar; do
  command -v "$tool" >/dev/null || { echo "Install $tool in WSL first." >&2; exit 1; }
done
[[ -d "$HOME/Code" ]] || mkdir "$HOME/Code"
mkdir -m 700 "$dest"
exclude=(--exclude='./.cache' --exclude=node_modules --exclude=.next
  --exclude='*.tsbuildinfo' --exclude=.venv --exclude='*/supabase/.temp'
  --exclude='*/supabase/.branches' --exclude='*/.git/hooks')
tar "${exclude[@]}" -cf - . | tar --no-same-owner --no-same-permissions -xf - -C "$dest"

cd "$dest"
git config --local core.filemode false
git config --local core.ignorecase false
git config --local core.autocrlf input
git fsck --no-dangling
git check-ignore -q apps/web/.env.local
if [[ -f "$src/apps/web/.env.local" ]]; then
  test -f apps/web/.env.local
  chmod 600 apps/web/.env.local
fi
git status --short
echo "Copy complete at $dest. Windows checkout unchanged."

cd apps/web
if ! node -e 'process.exit(process.platform==="linux" && Number(process.versions.node.split(".")[0])>=24 ? 0 : 1)' 2>/dev/null ||
   ! command -v npm >/dev/null || [[ $(command -v npm) == /mnt/* ]]; then
  echo "Install Linux Node 24 and npm, then run npm install, npm test and npm run check here: $PWD"
  exit 0
fi
npm install --no-audit --no-fund
npm test
npm run check
echo "Ready. Run cd ~/Code/UGNAI/apps/web && npm run dev -- -p 3001"
