# SelahKeep Capture MCP distribution

The [registry manifest](server.json) identifies the macOS stdio client. The native companion, Brave extension and enrollment are separate prerequisites. See the [client guide](../../packages/selahkeep-capture-mcp/README.md).

From packages/selahkeep-capture-mcp run `npm ci`, `npm test`, then `node package-client.mjs`. The private development package stays private. The build creates dist/client with pinned dependencies and resolves native files in the installed companion directory. The pack check permits only three JavaScript files, README.md and package.json. Install the tarball in a clean directory and verify that tools/list exposes only selahkeep_save_response. Never submit a production note as a release test.

Publish only the reviewed tarball with explicit authorization. Verify its public integrity and mcpName before publishing server.json with the official mcp-publisher. Verify the exact version in the public registry before announcing it. This package has an independent version from the web app.
