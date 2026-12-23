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
