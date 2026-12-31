// Run only against a production build made with synthetic CI settings.
import { createRequire, registerHooks } from "node:module";
import { createServer } from "node:http";
import { Socket } from "node:net";
import { join } from "node:path";
import assert from "node:assert/strict";

const require = createRequire(join(process.cwd(), "package.json"));
const baseline = process.argv.includes("--baseline");
const report = console.log;
let attempts = 0, queries = 0, failed = false;
let route = "startup", phase = "module";
const count = () => ({ route, phase, attempts, queries });
console.log = (label) => {
  if (typeof label === "string" && /^phase-(session|config)(-end)?$/.test(label)) phase = label;
};
// Keep framework diagnostics (which can include request details) out of the report.
console.warn = console.error = () => {};
process.env.NODE_ENV = "production";
process.env.DATABASE_URL = "postgres://test:test@127.0.0.1:45983/test";
// Turbopack bundles postgres.js. Instrument its dispatch in memory, without
// reading arguments. The recovery page is a positive control for both hooks.
globalThis.countDispatch = () => {
  queries++;
  if (queries === 1) report(count());
};
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (url.includes("/.next/server/chunks/") && url.endsWith(".js")) {
      result.source = Buffer.from(result.source).toString().replaceAll(
        "this.executed=!0)&&await 1&&this.handler(this)",
        "this.executed=!0)&&await 1&&(globalThis.countDispatch(),this.handler(this))"
      );
    }
    return result;
  },
});
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  if (Number(args[0]) === 45983) {
    attempts++;
    if (attempts === 1) report(count());
    queueMicrotask(() => this.destroy(new Error("offline")));
    return this;
  }
  return connect.apply(this, args);
};

async function check() {
  const app = require("next")({ dev: false, hostname: "127.0.0.1", port: 39471 });
  await app.prepare();
  const handler = app.getRequestHandler();
  const server = createServer((req, res) => {
    const host = req.headers["x-forwarded-host"];
    if (host === "www.selahkeep.com" || host === "ltg.tgoliveira11.tech") req.headers.host = host;
    return handler(req, res);
  });
  await new Promise(resolve => server.listen(39471, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:39471";
  const nonces = new Set();
  report(count());
  assert.equal(attempts + queries, 0);
  for (const [path, status] of [["/", 200], ...baseline ? [] : [["/capture-privacy", 200], ["/sitemap.xml", 200]], ["/robots.txt", baseline ? 404 : 200],
    ["/.git/HEAD", 404], ["/worklets/audio-capture-worklet.js", 200], ["/forgot-password", 200]]) {
    route = status === 404 && path !== "/robots.txt" ? "404" : path;
    for (const method of ["GET", "HEAD"]) {
      attempts = queries = 0;
      const times = [];
      const samples = path.startsWith("/worklets/") ? 1000 : 100;
      for (let i = 0; i <= samples; i++) {
        phase = method;
        const start = performance.now();
        const res = await fetch(origin + path, { method, redirect: "manual",
          headers: { "x-forwarded-host": i % 2 ? "www.selahkeep.com" : "ltg.tgoliveira11.tech" } });
        const body = await res.text();
        if (i) times.push(performance.now() - start);
        else report({ ...count(), phase: method + "-first", ms: performance.now() - start });
        assert.equal(res.status, status);
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
        const nonce = res.headers.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];
        assert.ok(nonce && !nonces.has(nonce));
        nonces.add(nonce);
        if (!baseline && path === "/" && method === "GET") {
          const head = body.split("</head>")[0];
          assert.ok(head.includes('<link rel="canonical" href="https://www.selahkeep.com/"'));
          assert.ok(head.includes('<meta name="google-site-verification" content="CGrtJLkTJuO0CY6OC_WCBiYKV1rCmz2hu1KSnECkFQo"'));
        }
        if (method === "HEAD") assert.equal(body, "");
        else if (!baseline && path === "/robots.txt") {
          assert.match(res.headers.get("content-type"), /^text\/plain/);
          assert.match(body, /^User-agent: \*/);
        }
        else if (!baseline && path === "/sitemap.xml") {
          assert.match(res.headers.get("content-type"), /xml/);
          assert.deepEqual([...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), ["https://www.selahkeep.com/"]);
        }
        else if (!baseline && res.headers.get("content-type")?.includes("text/html"))
          assert.ok(body.includes('nonce="' + nonce + '"'));
      }
      report({ ...count(), phase: method, p95: times.sort((a,b) => a-b)[samples * 0.95 - 1].toFixed(2) });
      if (path === "/forgot-password") assert.ok(attempts && queries);
      else if (!baseline && (attempts || queries)) failed = true;
    }
    if (process.env.TEST_BROWSER && (path === "/" || status === 404)) {
      phase = "browser";
      attempts = queries = 0;
      const { chromium } = require("playwright-core");
      const browser = await chromium.launch({ executablePath: process.env.TEST_BROWSER });
      try {
        const page = await browser.newPage();
        await page.route("**/*", request => request.request().url().startsWith(origin + "/")
          ? request.continue() : request.abort());
        await page.goto(origin + path, { waitUntil: "networkidle" });
        const hydrated = await page.evaluate(() => Array.from(document.links).some(link =>
          Object.keys(link).some(key => key.startsWith("__reactProps"))));
        if (!baseline) assert.ok(hydrated);
        phase = hydrated ? "hydrated" : "unhydrated";
        report(count());
        if (!baseline && (attempts || queries)) failed = true;
        if (hydrated && path === "/") {
          phase = "navigation";
          attempts = queries = 0;
          await page.locator('a[href="/login"]').first().click({ timeout: 5000 });
          await page.waitForURL("**/login", { timeout: 5000 });
          report({ ...count(), phase: "navigation" });
          if (!baseline) assert.ok(attempts && queries);
        }
      } finally {
        await browser.close();
      }
    }
  }
  if (process.env.SELAHKEEP_CAPTURE_ENABLED === "true" && process.env.AUTH_API_KEYS_ENABLED === "true") {
    for (const action of ["authorize", "redeem", "commit"]) {
      route = "/api/integrations/capture/" + action;
      phase = "reject";
      attempts = queries = 0;
      const headers = { "content-type": "application/json" };
      if (action === "commit") headers.origin = process.env.APP_BASE_URL;
      const res = await fetch(origin + route, { method: "POST", headers, body: "{}" });
      assert.equal(res.status, action === "authorize" ? 401 : 400);
      report(count());
      assert.equal(attempts + queries, 0);
    }
  }
  assert.ok(!failed);
}
check().then(() => process.exit(0), error => {
  report({ ...count(), phase: phase + "-failure-" + error.stack?.match(/check-public-db.mjs:(\d+)/)?.[1] });
  process.exit(1);
});
