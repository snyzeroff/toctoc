#!/bin/bash
# Builds and installs Toc Toc on this Mac from the source code.
# Usage, in Terminal:
#   bash scripts/installer-mac.sh
# The first time takes 5 to 10 minutes (downloading tools and compiling).
set -e
cd "$(dirname "$0")/.."

echo "▶︎ Checking tools…"
if ! xcode-select -p >/dev/null 2>&1; then
  echo "Apple's developer tools are missing: a window will open."
  echo "Click \"Install\", wait until it finishes, then run this script again."
  xcode-select --install || true
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing: install the \"LTS\" version from https://nodejs.org, then run this script again."
  exit 1
fi
if ! command -v cargo >/dev/null 2>&1; then
  if [ -x "$HOME/.cargo/bin/cargo" ]; then
    export PATH="$HOME/.cargo/bin:$PATH"
  else
    echo "▶︎ Installing Rust (official rustup tool)…"
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
    export PATH="$HOME/.cargo/bin:$PATH"
  fi
fi

echo "▶︎ Preparing…"
npm install --no-fund --no-audit

echo "▶︎ Building Toc Toc (a few minutes)…"
npx tauri build --bundles app

APP="src-tauri/target/release/bundle/macos/Toc Toc.app"
echo "▶︎ Installing into Applications…"
osascript -e 'quit app "Toc Toc"' >/dev/null 2>&1 || true
sleep 1
rm -rf "/Applications/Toc Toc.app"
cp -R "$APP" /Applications/
# application fabriquée ici : on retire tout marquage « téléchargé d'Internet »
xattr -cr "/Applications/Toc Toc.app" || true
open "/Applications/Toc Toc.app"
echo "✅ Toc Toc is installed in Applications and has just opened (icon in the menu bar, top right)."
