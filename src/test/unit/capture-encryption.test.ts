import { it, expect, vi } from "vitest";
import { prepareCapture } from "@/lib/crypto-client/capture";
import { captureBundle, captureDigest } from "@/lib/validation/capture";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";
import { decryptVaultIndex } from "@/lib/crypto-client/vault-index";
import { decryptNote } from "@/lib/crypto-client/notes";
import { captureApi } from "@/lib/api-client/capture";
import { apiClient } from "@/lib/api-client/client";

it("round trips exact text, preserves the index and never sends a plaintext note to HTTP", async () => {
  const owner = crypto.randomUUID(),
    key = await generateAesKey();
  const text = "SENTINEL-PRIVATE-LETTER-DO-NOT-STORE-PLAINTEXT-12345";
  const check = vi.fn();
  const first = await prepareCapture(
    owner,
    crypto.randomUUID(),
    "Title one",
    text,
    null,
    key,
    check,
  );
  const next = await prepareCapture(
    owner,
    crypto.randomUUID(),
    "Title two",
    text,
    first.bundle.index,
    key,
    check,
  );
  const { note, index } = next.bundle;
  for (const malformed of [
    { ...index, aad: { ...index.aad, context: text } },
    { ...index, iv: "invalid" },
    { ...index, ciphertext: "plain text" },
  ]) {
    expect(
      captureBundle.safeParse({ ...next.bundle, index: malformed }).success,
    ).toBe(false);
  }
  expect((await decryptVaultIndex(index, owner, key)).entries.length).toBe(2);
  expect(
    (
      await decryptNote(
        note.encryptedMetadata,
        note.encryptedBody,
        note.encryptedWrappedNoteKey,
        key,
      )
    ).body === text,
  ).toBe(true);
  expect(await captureDigest(next.bundle)).toEqual(next.digest);
  expect(await captureDigest({ x: 1, y: 2 })).toEqual(
    await captureDigest({ y: 2, x: 1 }),
  );
  expect(
    captureBundle.safeParse({ ...next.bundle, note: { ...note, title: text } })
      .success,
  ).toBe(false);
  const post = vi.spyOn(apiClient, "post").mockResolvedValue({});
  await captureApi.pair();
  await captureApi.list();
  await captureApi.revoke("test");
  await captureApi.commit({ bundle: next.bundle, ticket: "fixture" });
  expect(JSON.stringify(post.mock.calls).includes(text)).toBe(false);
  expect(check).toHaveBeenCalledTimes(14);
  post.mockRestore();
});
it("aborts after lease invalidation and rejects oversized UTF-8", async () => {
  const key = await generateAesKey();
  const owner = crypto.randomUUID();
  const check = vi
    .fn()
    .mockImplementationOnce(() => {})
    .mockImplementation(() => {
      throw new Error("locked");
    });
  await expect(
    prepareCapture(owner, crypto.randomUUID(), "title", "ok", null, key, check),
  ).rejects.toThrow("locked");
  await expect(
    prepareCapture(
      owner,
      crypto.randomUUID(),
      "title",
      "字".repeat(30000),
      null,
      key,
      () => {},
    ),
  ).rejects.toThrow();
});
