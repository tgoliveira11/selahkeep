import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright-core");
import assert from "node:assert/strict";
(async () => {
  const b = await chromium.launch({ executablePath: process.env.TEST_BROWSER });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(8000);
    const home = "https://www.selahkeep.com/";
    let n = 0,
      third = 0;
    await p.route("**/*", async (r) => {
      const req = r.request(),
        url = req.url();
      if (url.startsWith("https://www.googletagmanager.com/gtag/js?")) {
        assert.equal(new URL(url).searchParams.get("id"), "G-1234567890");
        assert(!req.headers().referer);
        n++;
        return r.fulfill({
          contentType: "application/javascript",
          body: 'window.testCount=dataLayer.filter(x=>x[0]==="event"&&x[1]==="page_view"&&x[2].page_location==="https://www.selahkeep.com/").length',
        });
      }
      if (!url.startsWith(home)) {
        third++;
        return r.abort();
      }
      const response = await r.fetch({
        headers: {
          ...(await req.allHeaders()),
          host: "www.selahkeep.com",
          ...(url.endsWith("/public-view")
            ? { "sec-fetch-dest": "iframe", "sec-fetch-site": "same-origin" }
            : {}),
        },
        url: url.replace(home, "http://127.0.0.1:3271/"),
        maxRedirects: 0,
      });
      if (url.endsWith("/public-view")) assert.equal(response.status(), 200);
      return r.fulfill({ response });
    });
    const go = async (path) => {
      await p.goto(home + path);
      await p.waitForTimeout(600);
    };
    await go("");
    assert.equal(n, 0);
    await p.getByText("Decline", { exact: true }).click();
    await go("");
    assert.equal(n, 0);
    await p.getByText("Allow analytics", { exact: true }).click();
    await p.waitForTimeout(900);
    assert.equal(n, 1);
    assert.equal(await p.frames()[1].evaluate(() => window.testCount), 1);
    for (const path of ["?test=private", "#mcp", "login", "capture-privacy"]) {
      await go(path);
      assert.equal(n, 1);
    }
    await go("");
    assert.equal(n, 2);
    await p.getByText("Turn off analytics").click();
    await go("");
    assert.equal(n, 2);
    assert.equal(third, 0);
    console.log(
      "consent, exclusion, withdrawal and no external requests passed",
    );
  } finally {
    await b.close();
  }
})();
