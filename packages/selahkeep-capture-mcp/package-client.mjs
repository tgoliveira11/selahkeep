import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../docs/distribution/server.json"));
const pkg = manifest.packages[0];
const lock = JSON.parse(read("package-lock.json"));
const out = new URL("dist/client/", import.meta.url);
mkdirSync(out, { recursive: true });
const files = ["server.mjs", "inbox.mjs", "signal.mjs"];
assert.equal(pkg.version, manifest.version);
assert.ok(read("server.mjs").includes('version: "' + pkg.version + '"'));
assert.ok(read("README.md").includes(pkg.identifier + "@" + pkg.version));
const metadata = {
  name: pkg.identifier,
  version: pkg.version,
  mcpName: manifest.name,
  description: manifest.description,
  homepage: manifest.websiteUrl,
  repository: {
    type: "git",
    url: "git+" + manifest.repository.url + ".git",
    directory: manifest.repository.subfolder,
  },
  type: "module",
  engines: { node: ">=24" },
  os: ["darwin"],
  bin: { "selahkeep-capture-mcp": "server.mjs" },
  files,
  dependencies: Object.fromEntries(
    Object.keys(lock.packages[""].dependencies).map((name) => [
      name,
      lock.packages["node_modules/" + name].version,
    ]),
  ),
};
writeFileSync(
  new URL("package.json", out),
  JSON.stringify(metadata, null, 2) + "\n",
);
copyFileSync(new URL("README.md", import.meta.url), new URL("README.md", out));
for (const file of files) {
  // The standalone tarball resolves only the user's existing companion installation.
  const input = read(file);
  const source = input.replace(
    /new URL\("\.\/dist\/(offer|capture-host|inbox\.signal)", import\.meta\.url\)/g,
    'pathToFileURL(join(homedir(), "Library/Application Support/SelahKeep/Capture/dist/$1"))',
  );
  assert.notEqual(source, input);
  assert.ok(!source.includes("./dist/"));
  const prefix =
    (file === "server.mjs" ? "#!/usr/bin/env node\n" : "") +
    'import {homedir} from "node:os";\nimport {join} from "node:path";\nimport {pathToFileURL} from "node:url";\n';
  writeFileSync(new URL(file, out), prefix + source, {
    mode: file === "server.mjs" ? 0o755 : 0o644,
  });
}
const [pack] = JSON.parse(
  execFileSync("npm", ["pack", "--ignore-scripts", "--json"], { cwd: out }),
);
assert.deepEqual(
  pack.files.map((f) => f.path).sort(),
  [...files, "README.md", "package.json"].sort(),
);
console.log(pack.filename, pack.integrity);
