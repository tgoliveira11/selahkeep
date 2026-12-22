import { apiClient } from "./client";
import type { CaptureBundle } from "@/lib/validation/capture";

export type CaptureKey = { keyId: string; expiresAt: string };
export type CaptureCommit = { bundle: CaptureBundle; ticket: string };
const base = "/api/integrations/capture/";
export const captureApi = {
  pair: (replace?: string) =>
    apiClient.post<{ code: string }>(base + "pair", { replace }),
  list: () => apiClient.post<{ keys: CaptureKey[] }>(base + "list", {}),
  revoke: (keyId: string) => apiClient.post(base + "revoke", { keyId }),
  commit: (operation: CaptureCommit) =>
    apiClient.post<{ saved: true }>(base + "commit", operation),
};
