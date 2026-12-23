import type { PendingCapture } from "@/lib/validation/capture-inbox";
import { apiClient } from "./client";
import type { CaptureBundle } from "@/lib/validation/capture";

export type CaptureKey = { inbox?: boolean; keyId: string; expiresAt: string };
export type CaptureCommit = { bundle: CaptureBundle; ticket: string };
const base = "/api/integrations/capture/";
export const captureApi = {
  enroll: (digest: string) =>
    apiClient.post<{ code: string }>(base + "enroll", { digest }),
  pending: () =>
    apiClient.post<{ item: PendingCapture | null }>(base + "pending", {}),
  import: (bundle: CaptureBundle) =>
    apiClient.post<{ saved: true }>(base + "import", { bundle }),
  pair: (replace?: string) =>
    apiClient.post<{ code: string }>(base + "pair", { replace }),
  list: () => apiClient.post<{ keys: CaptureKey[] }>(base + "list", {}),
  revoke: (keyId: string) => apiClient.post(base + "revoke", { keyId }),
  commit: (operation: CaptureCommit) =>
    apiClient.post<{ saved: true }>(base + "commit", operation),
};
