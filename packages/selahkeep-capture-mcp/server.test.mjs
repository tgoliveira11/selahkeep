import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("stdio exposes only capture and never reflects content or accepts resource operations", async () => {
  const client = new Client({ name: "local-test", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["server.mjs"],
    env: {},
  });
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const name = "selahkeep_save_response";
    assert.deepEqual(
      tools.map((t) => t.name),
      [name],
    );
    assert.deepEqual(Object.keys(client.getServerCapabilities()), ["tools"]);
    for (const args of [
      {},
      { responseText: " " },
      { responseText: "a", id: "b" },
      { responseText: "字".repeat(30000) },
      { responseText: "a".repeat(32001) },
    ]) {
      const result = await client.callTool({ name, arguments: args });
      assert.equal(result.structuredContent.status, "not_completed");
    }
    for (const op of [
      "list_notes",
      "get_note",
      "update_note",
      "search_shared",
    ]) {
      const result = await client.callTool({
        name: "selahkeep_" + op,
        arguments: { responseText: "private" },
      });
      assert.equal(result.isError, true);
      assert.equal(JSON.stringify(result).includes("private"), false);
    }
  } finally {
    await client.close();
  }
});

test("deposit binds the destination and note ID without revealing text", async () => {
  const { sealResponse } = await import("./inbox.mjs");
  const { compactDecrypt } = await import("jose");
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 3072,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"],
  );
  const spki = Buffer.from(
    await crypto.subtle.exportKey("spki", publicKey),
  ).toString("base64url");
  const recipient = crypto.randomUUID();
  const sample = "Private capture fixture";
  const packet = await sealResponse({ recipient, spki }, sample);
  assert.equal(JSON.stringify(packet).includes(sample), false);
  const { protectedHeader, plaintext } = await compactDecrypt(
    packet.sealed,
    privateKey,
  );
  assert.deepEqual(protectedHeader, {
    alg: "RSA-OAEP-256",
    enc: "A256GCM",
    kid: recipient,
    jti: packet.id,
  });
  assert.equal(new TextDecoder().decode(plaintext), sample);
});

test("marker carries one constant byte and rejects symbolic links", async () => {
  const { signalInbox } = await import("./signal.mjs");
  const fs = await import("node:fs");
  const dir = fs.mkdtempSync(
    (await import("node:os")).tmpdir() + "/capture-signal-",
  );
  try {
    const path = dir + "/marker";
    signalInbox(path);
    assert.ok(!fs.existsSync(path));
    fs.writeFileSync(path, "", { mode: 0o600 });
    fs.symlinkSync(path, dir + "/link");
    signalInbox(dir + "/link");
    assert.equal(fs.statSync(path).size, 0);
    signalInbox(path);
    signalInbox(path);
    assert.equal(fs.readFileSync(path, "utf8"), "1");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("event channel accepts top-level subscribers only and filters native replies", async () => {
  const { runInNewContext } = await import("node:vm");
  const { readFileSync } = await import("node:fs");
  const event = () => ({
    addListener(fn) {
      this.emit = fn;
    },
  });
  const frames = [];
  let opens = 0,
    closed = 0;
  const channel = {
    onMessage: event(),
    onDisconnect: event(),
    disconnect() {
      closed++;
    },
  };
  const runtime = {
    onMessageExternal: event(),
    onConnectExternal: event(),
    connectNative(name) {
      assert.equal(name, "com.selahkeep.capture.events");
      opens++;
      return channel;
    },
  };
  runInNewContext(
    readFileSync(new URL("./extension/worker.js", import.meta.url), "utf8"),
    { chrome: { runtime } },
  );
  const origin = "https://www.selahkeep.com";
  const subscribe = (frameId, site = origin) => {
    const port = {
      name: "inbox-v1",
      sender: { origin: site, tab: {}, frameId, url: site + "/notes" },
      disconnect() {
        this.closed = true;
      },
      onDisconnect: event(),
      postMessage(value) {
        frames.push(value);
      },
    };
    runtime.onConnectExternal.emit(port);
    return port;
  };
  assert.ok(subscribe(1).closed);
  assert.ok(subscribe(0, origin + ".invalid").closed);
  assert.equal(opens, 0);
  const a = subscribe(0),
    b = subscribe(0);
  assert.equal(opens, 1);
  channel.onMessage.emit("inbox");
  channel.onMessage.emit({ responseText: "ignored" });
  assert.deepEqual(frames, []);
  channel.onMessage.emit("ready");
  a.onDisconnect.emit();
  assert.equal(closed, 0);
  channel.onMessage.emit("inbox");
  assert.deepEqual(frames, ["ready", "ready", "inbox"]);
  b.onDisconnect.emit();
  assert.equal(closed, 1);
});
