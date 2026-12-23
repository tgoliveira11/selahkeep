#!/bin/sh
# Personal source installation. Never overwrite an existing browser registration.
set -eu
umask 077
cd "$(dirname "$0")"
root="$HOME/Library/Application Support"
hosts="$root/BraveSoftware/Brave-Browser/NativeMessagingHosts"
target="$root/SelahKeep/Capture"
manifest=com.selahkeep.capture.json
test "$(uname -s)" = Darwin
test -x "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
command -v codex >/dev/null
events=com.selahkeep.capture.events.json
if test -e "$hosts/$events" || test -e "$hosts/$manifest" || test -e "$target" || codex mcp get selahkeep_capture >/dev/null 2>&1; then
  echo "Existing installation detected. Revoke and remove the previous installation first." >&2
  exit 1
fi
mkdir -p "$root/SelahKeep" "$hosts"
mkdir "$target"
cp -R native extension package.json package-lock.json server.mjs inbox.mjs signal.mjs server.test.mjs build.sh "$target/"
cd "$target"
npm ci --ignore-scripts --no-audit --no-fund
sh build.sh production
npm test
codesign --verify --strict dist/capture-host
codesign --verify --strict dist/capture-events
ln "$target/dist/$events" "$hosts/$events"
ln "$target/dist/$manifest" "$hosts/$manifest"
codex mcp add selahkeep_capture -- "$(command -v node)" "$target/server.mjs"
printf 'In Brave, load the unpacked extension from %s/dist/extension and pair at https://www.selahkeep.com/capture.\n' "$target"
