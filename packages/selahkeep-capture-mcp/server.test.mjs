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
