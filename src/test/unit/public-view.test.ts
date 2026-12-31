import { afterEach, describe, expect, it, vi } from "vitest";
import { measurementFrame } from "@/lib/marketing/measurement-frame";
import { publicHome } from "@/lib/marketing/measurement";

function frame(
  extra: Record<string, string> = {},
  url = publicHome + "public-view",
) {
  return measurementFrame(
    new Request(url, {
      headers: {
        "sec-fetch-site": "same-origin",
        "sec-fetch-dest": "iframe",
        ...extra,
      },
    }),
  );
}

describe("public homepage count", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it("isolates the tag and excludes non-production, sessions and navigation", async () => {
    vi.stubEnv("GA4_MEASUREMENT_ID", "G-1234567890");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(frame().status).toBe(404);
    vi.stubEnv("VERCEL_ENV", "production");
    for (const [key, value] of Object.entries({
      cookie: "__Secure-next-auth.session-token.0=fixture",
      authorization: "fixture",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "cross-site",
      referer: publicHome + "login",
      dnt: "1",
      "sec-gpc": "1",
    }))
      expect(frame({ [key]: value }).status).toBe(404);
    for (const url of [
      publicHome + "public-view?test",
      "https://example.org/public-view",
      publicHome + "login",
    ])
      expect(frame({}, url).status).toBe(404);
    const response = frame();
    expect(response.status).toBe(200);
    const policy = response.headers.get("content-security-policy");
    expect(policy).toContain("sandbox allow-scripts;");
    expect(policy).not.toContain("allow-same-origin");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(frame().headers.get("content-security-policy")).not.toEqual(policy);
    const html = await response.text();
    expect(html).toContain("event.source !== parent");
    expect(html).toContain(
      'page_location:"https://www.selahkeep.com/",page_referrer:""',
    );
    expect(html).toContain("send_page_view:false");
    expect(html).toContain('gtag("set","send_page_view",false)');
    expect(html.split('gtag("event","page_view"')).toHaveLength(2);
    expect(html).toContain('Object.defineProperty(document,"cookie"');
    vi.stubEnv("GA4_MEASUREMENT_ID", "invalid");
    expect(frame().status).toBe(404);
  });
});
