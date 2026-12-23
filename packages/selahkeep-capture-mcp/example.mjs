import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

const client = new Client({ name: "capture-example", version: "1" });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("./server.mjs", import.meta.url))],
      env: {},
    }),
  );
  const result = await client.callTool({
    name: "selahkeep_save_response",
    arguments: {
      responseText:
        "Uma resposta de exemplo.\n\nVocê pode editar este texto antes de salvar.",
    },
  });
  if (result.structuredContent?.status === "stored")
    console.log("Captura cifrada salva no servidor.");
  else if (result.structuredContent?.status !== "submitted")
    throw new Error("Capture unavailable");
  else console.log("Clique em Receive response em até dois minutos.");
  await new Promise((resolve) => setTimeout(resolve, 120000));
} finally {
  await client.close();
}
