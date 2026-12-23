#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist
test_id=$(uuidgen)
bin="dist/keychain-test-$test_id"
swiftc -D LOCAL_CAPTURE -D KEYCHAIN_TEST -parse-as-library -import-objc-header native/bridge.h native/browser.swift native/host.swift dist/channel.o -o "$bin"
trap '"$bin" cleanup "$test_id"; unlink "$bin"' EXIT
for step in create preview rotate preview delete; do
  "$bin" "$step" "$test_id"
  echo "$step OK"
done
