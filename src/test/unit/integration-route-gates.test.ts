import { afterEach, expect, it, vi } from "vitest";
import Integrations from "@/app/(vault)/settings/integrations/page";
import CaptureLayout from "@/app/(vault)/capture/layout";

vi.mock("@/features/integrations/integrations-settings-page", () => ({
  default: () => null,
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
  notFound: () => {
    throw new Error("404");
  },
}));
afterEach(() => vi.unstubAllEnvs());

it("returns disabled sharing links to account even when Capture is enabled", () => {
  vi.stubEnv("INTEGRATIONS_ENABLED", "false");
  vi.stubEnv("SELAHKEEP_CAPTURE_ENABLED", "true");
  vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
  expect(Integrations).toThrow("/settings/account");
  expect(CaptureLayout({ children: "setup" })).toBe("setup");
});

it.each([
  ["true", "false"],
  ["false", "true"],
  ["false", "false"],
])(
  "guards both Capture routes independently of sharing (%s, %s)",
  (capture, keys) => {
    vi.stubEnv("INTEGRATIONS_ENABLED", "true");
    vi.stubEnv("SELAHKEEP_CAPTURE_ENABLED", capture);
    vi.stubEnv("AUTH_API_KEYS_ENABLED", keys);
    expect(Integrations()).toBeTruthy();
    expect(() => CaptureLayout({ children: "setup" })).toThrow("404");
  },
);
