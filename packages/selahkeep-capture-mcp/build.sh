#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist/extension
cp extension/* dist/extension/
clang -Wall -Werror -DOFFER native/channel.c -o dist/offer
clang -Wall -Werror -c native/channel.c -o dist/channel.o
case "${1:-production}" in
  local)
    sed -i '' 's|https://www.selahkeep.com|http://localhost:3001|g' dist/extension/worker.js
    sed -i '' 's|https://www.selahkeep.com|http://localhost|g' dist/extension/manifest.json
    set -- -D LOCAL_CAPTURE ;;
  production) set -- ;;
  *) exit 1 ;;
esac
swiftc "$@" -parse-as-library -import-objc-header native/bridge.h native/browser.swift native/host.swift dist/channel.o -o dist/capture-host
codesign --force --sign - --identifier com.selahkeep.capture dist/capture-host
swiftc -parse-as-library native/browser.swift native/events.swift -o dist/capture-events
codesign --force --sign - --identifier com.selahkeep.capture.events dist/capture-events
(umask 077; touch dist/inbox.signal)
node --input-type=module <<'JS'
import {writeFileSync} from "node:fs";
const host={
  name:"com.selahkeep.capture",description:"SelahKeep response handoff",path:process.cwd()+"/dist/capture-host",
  type:"stdio",allowed_origins:["chrome-extension://jlmfhmbefoolahhkcmfmogdmiifmmafg/","chrome-extension://mbadnlcmggaoiblppfepfnainkapgmbm/"]
};
writeFileSync("dist/com.selahkeep.capture.json", JSON.stringify(host,null,2));
writeFileSync("dist/com.selahkeep.capture.events.json", JSON.stringify({
  ...host,name:"com.selahkeep.capture.events",description:"SelahKeep inbox notifications",
  path:process.cwd()+"/dist/capture-events"
},null,2));
JS
