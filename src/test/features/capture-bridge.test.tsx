import { afterEach, expect, it, vi } from "vitest";
import { handoff } from "@/features/capture/bridge";

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("prefers the store and only falls back when no receiver exists", async () => {
  window.history.replaceState(null, "", "/capture");
  const sendMessage = vi.fn()
    .mockRejectedValueOnce(new Error("Could not establish connection. Receiving end does not exist."))
    .mockResolvedValueOnce({ responseText: "example" })
    .mockRejectedValueOnce(new Error("disconnected"));
  vi.stubGlobal("chrome", { runtime: { sendMessage } });
  await expect(handoff("owner", { action: "receive" })).resolves.toBe("example");
  await expect(handoff("owner", { action: "receive" })).rejects.toThrow("disconnected");
  expect(sendMessage.mock.calls.map(([id]) => id)).toEqual([
    "jlmfhmbefoolahhkcmfmogdmiifmmafg",
    "mbadnlcmggaoiblppfepfnainkapgmbm",
    "jlmfhmbefoolahhkcmfmogdmiifmmafg",
  ]);
});
