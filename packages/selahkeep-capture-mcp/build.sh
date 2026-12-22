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
swiftc "$@" -parse-as-library -import-objc-header native/bridge.h native/host.swift dist/channel.o -o dist/capture-host
codesign --force --sign - --identifier com.selahkeep.capture dist/capture-host
node --input-type=module <<'JS'
import {writeFileSync} from "node:fs";
writeFileSync("dist/com.selahkeep.capture.json",JSON.stringify({
  name:"com.selahkeep.capture",description:"SelahKeep response handoff",path:process.cwd()+"/dist/capture-host",
  type:"stdio",allowed_origins:["chrome-extension://jlmfhmbefoolahhkcmfmogdmiifmmafg/","chrome-extension://mbadnlcmggaoiblppfepfnainkapgmbm/"]
},null,2));
JS
