import { signalInbox } from "./signal.mjs";
import { deposit } from "./inbox.mjs";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const name = "selahkeep_save_response";
const tool = {
  name,
  description:
    "Send only the explicitly requested response. stored means encrypted server inbox, imported when the open vault receives the signal or at unlock. submitted means manual review required in AI Capture within two minutes. Never claim an indexed note from these receipts.",
  inputSchema: {
    type: "object",
    properties: {
      responseText: { type: "string", minLength: 1, maxLength: 32000 },
    },
    additionalProperties: false,
    required: ["responseText"],
  },
  outputSchema: {
    type: "object",
    properties: {
      status: {
        type: "string",
        enum: ["submitted", "stored", "not_completed"],
      },
    },
    required: ["status"],
    additionalProperties: false,
  },
};
const server = new Server(
  { name: "selahkeep-capture", version: "0.1.0" },
  { capabilities: { tools: {} } },
);
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [tool],
}));

function offer(text) {
  return new Promise((resolve) => {
    // No secret, session, command line payload, file, network or browser control.
    const child = spawn(
      fileURLToPath(new URL("./dist/offer", import.meta.url)),
      [],
      {
        env: {},
        stdio: ["pipe", "pipe", "ignore"],
        timeout: 125000,
      },
    );
    child.on("error", () => resolve(false));
    child.on("exit", () => resolve(false));
    child.stdin.on("error", () => resolve(false));
    child.stdout.once("data", (bytes) => resolve(bytes.toString() === "ready"));
    child.stdin.end(Buffer.from(text));
  });
}
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const args = params.arguments;
  const text = args?.responseText;
  const ok =
    params.name === name &&
    args &&
    Object.keys(args).length === 1 &&
    typeof text === "string" &&
    text.trim() &&
    text.isWellFormed() &&
    !text.includes("\0") &&
    [...text].length <= 32000 &&
    Buffer.byteLength(text) <= 65536;
  let status = ok ? await deposit(text) : "not_completed";
  if (status === "stored") signalInbox();
  if (status === "manual")
    status = (await offer(text)) ? "submitted" : "not_completed";
  return {
    structuredContent: { status },
    content: [{ type: "text", text: status }],
    isError: status === "not_completed",
  };
});
await server.connect(new StdioServerTransport());
