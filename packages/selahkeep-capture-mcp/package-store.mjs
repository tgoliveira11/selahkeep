// Run in the trusted SelahKeep source checkout after npm ci.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = new URL("./", import.meta.url);
const out = new URL("dist/store/", root);
mkdirSync(out, { recursive: true });
const manifest = JSON.parse(readFileSync(new URL("extension/manifest.json", root), "utf8"));
const worker = readFileSync(new URL("extension/worker.js", root), "utf8");
if (JSON.stringify(manifest.permissions) !== '["nativeMessaging"]' ||
    JSON.stringify(manifest.externally_connectable.matches) !== '["https://www.selahkeep.com/*"]' ||
    !worker.includes('const allowed = "https://www.selahkeep.com"') ||
    worker.includes("localhost")) throw new Error("Unexpected store configuration");
// Chrome Web Store assigns the signing identity to the draft.
delete manifest.key;
manifest.description = "Save MCP responses as encrypted notes in SelahKeep. Review manually or enable automatic delivery. Requires the Mac companion.";
manifest.icons = {};
for (const size of [16, 32, 48, 128]) {
  const name = "capture-" + size + ".png";
  const pad = size === 128 ? 16 : 0;
  await sharp(fileURLToPath(new URL("../../src/app/icon.svg",root)),{density:384})
    .resize(size - pad * 2)
    .extend({top:pad,bottom:pad,left:pad,right:pad,background:{r:0,g:0,b:0,alpha:0}})
    .png().toFile(fileURLToPath(new URL(name,out)));
  manifest.icons[size]=name;
}
writeFileSync(new URL("worker.js",out), worker);
writeFileSync(new URL("manifest.json",out), JSON.stringify(manifest,null,2));
const zip = execFileSync("zip",["-X","-q","-","manifest.json","worker.js",...Object.values(manifest.icons)],{cwd:out});
writeFileSync(new URL("../SelahKeep-Capture.zip",out),zip);
