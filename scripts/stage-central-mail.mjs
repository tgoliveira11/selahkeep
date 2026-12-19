// Fresh deployment artifact only. Never stage untracked secrets or deployment metadata.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";

const target = mkdtempSync(join(tmpdir(), "mail-stage-"));
const read = path => readFileSync(path, "utf8");
const save = (path, contents) => {
  mkdirSync(dirname(join(target,path)), {recursive:true});
  writeFileSync(join(target,path), contents);
};
const tracked = execFileSync("git", ["ls-files","-z","src","public","LICENSE","next.config.ts",
  "postcss.config.mjs","tailwind.config.ts","tsconfig.json","scripts/copy-ffmpeg.mjs"], {encoding:"utf8"})
  .split("\0").filter(Boolean);
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
const original = Array.from(new Set([...tracked, "src/lib/central-mail.ts"]));
for (const path of original) {
  if (/\.(test|spec)\.tsx?$|\/(?:__tests__|test)\//.test(path)) continue;
  assert(lstatSync(path).isFile());
  const dest = join(target,path);
  mkdirSync(dirname(dest), {recursive:true});
  if (/^src\/(?:app\/(?:admin|api)\/outpost\/|app\/api\/cron\/outpost-send\/|lib\/(?:env\/)?outpost[.-]|components\/outpost-admin-provider|(?:server\/email|modules\/email\/core)\/smtp-provider\.ts)/.test(path)) continue;
  if (!/^src\/.*\.(tsx?|css)$/.test(path)) {
    copyFileSync(path,dest);
    continue;
  }
  let text = read(path);
  if (path === "src/modules/email/core/send-email.ts") {
    text = `import { submitCentralMail } from "@/lib/central-mail";

export type SendEmailInput = { to: string; subject: string; html: string; text: string };

export async function sendEmail(input: SendEmailInput): Promise<void> {
  if (process.env.OUTPOST_ENCRYPTION_MODE !== "ml-kem-768") throw Error("Strict mail encryption required");
  await submitCentralMail("account", input);
}
`;
  } else if (path === "src/modules/email/index.ts") {
    text = 'export * from "./core/send-email";\n';
  } else if (path === "src/lib/admin/admin-hub-links.ts") {
    text = text.replace(/export const OUTPOST_HUB_LINKS[\s\S]*?\n\];/, "").replace(/^export const OUTPOST_NAV_ITEMS.*$/m,"");
  } else if (path === "src/app/globals.css") {
    text = text.replace(/^@import "@tgoliveira\/outpost\/styles.css";$/m,"");
  } else if (/^src\/(?:app\/admin\/(?:page|layout)|components\/admin-(?:overview-page|nav))\.tsx$/.test(path)) {
    text = text.replace(/<AdminHubSection\s+title="Outpost"[\s\S]*?\/>/,"")
      .replace(/ outpostAdminBase=\{\w+\}/g,"")
      .replace(/^.*(?:OutpostAdminProvider|buildOutpostEnvConfig|OUTPOST_HUB_LINKS|OUTPOST_NAV_ITEMS|outpostAdminBase).*$/gm,"");
  }
  text = text.replaceAll("account auth, Outpost email, and vault", "account auth and vault");
  assert.doesNotMatch(text, /@tgoliveira\/outpost|@\/lib\/outpost|outpostAdmin|OUTPOST_HUB_LINKS|OUTPOST_NAV_ITEMS/,path);
  save(path,text);
}
delete pkg.dependencies["@tgoliveira/outpost"];
delete lock.packages[""].dependencies["@tgoliveira/outpost"];
for (const name of Object.keys(lock.packages)) {
  if (/(^|\/)node_modules\/@tgoliveira\/outpost(\/|$)/.test(name)) delete lock.packages[name];
}
pkg.scripts={postinstall:pkg.scripts.postinstall,prebuild:pkg.scripts.prebuild,build:"next build",typecheck:"tsc --noEmit",start:"next start"};
const config=JSON.parse(read("vercel.json"));
config.crons=config.crons.filter(c=>c.path!=="/api/cron/outpost-send");
save("vercel.json", JSON.stringify(config,null,2)+"\n");
save("package.json",JSON.stringify(pkg,null,2)+"\n");
save("package-lock.json",JSON.stringify(lock,null,2)+"\n");
console.log(target);
