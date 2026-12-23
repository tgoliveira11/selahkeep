# SelahKeep Capture MCP

Save a selected assistant response as a new encrypted note in [SelahKeep](https://www.selahkeep.com/#mcp). The local stdio server exposes one tool, `selahkeep_save_response`, with one string argument, `responseText`. It cannot list, retrieve or edit existing notes.

## Before running

Use Node.js 24 or later on macOS with Brave, an enabled SelahKeep account, the Capture extension and the [Mac companion](https://github.com/tgoliveira11/selahkeep/blob/main/docs/CAPTURE_MCP.md). The npm package contains only the stdio client. It does not install the extension or the native executables. The companion installer already registers a local copy in Codex. Use the following configuration as an alternative for a trusted MCP host after installing the companion.

```json
{
  "mcpServers": {
    "selahkeep_capture": {
      "command": "npx",
      "args": ["-y", "@tgoliveira/selahkeep-capture-mcp@0.2.0"]
    }
  }
}
```

Open AI Capture in your unlocked vault and pair for manual review or explicitly enable the automatic inbox. Require confirmation for tool use. Anyone with tool access on this Mac can submit responses to the enabled destination. Never put credentials in the prompt or client configuration.

Ask “Save your previous answer as a new SelahKeep note.” A `stored` receipt confirms encrypted server storage. An open vault imports on local notification. Otherwise unlock or choose Check inbox. A `submitted` receipt means manual review within two minutes. For `not_completed`, check the companion and connection before resending.

The Keychain credential remains with the Mac companion. [Privacy and controls](https://www.selahkeep.com/capture-privacy).
