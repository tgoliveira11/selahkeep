import { encryptNote } from "./notes";
import { encryptNoteVersion } from "./note-versions";
import {
  addVaultIndexEntry,
  createEmptyVaultIndex,
  decryptVaultIndex,
  encryptVaultIndex,
} from "./vault-index";
import { createLifecycleEvent } from "@/lib/notes/note-lifecycle";
import {
  metadataToIndexEntry,
  normalizeNoteMetadata,
} from "@/lib/notes/note-metadata";
import { captureBundle, captureDigest } from "@/lib/validation/capture";
import type { EncryptedPayload } from "@/lib/validation/encrypted-payload";

export async function prepareCapture(
  owner: string,
  id: string,
  title: string,
  body: string,
  previous: EncryptedPayload | null,
  key: CryptoKey,
  check: () => void,
) {
  check();
  if (
    !title.trim() ||
    !body.trim() ||
    new TextEncoder().encode(body).length > 65536
  )
    throw new Error("Invalid response size");
  const metadata = normalizeNoteMetadata({
    title: title.trim(),
    lifecycleEvents: [
      createLifecycleEvent("created", new Date().toISOString()),
    ],
  });
  const note = await encryptNote(owner, id, { ...metadata, body }, key);
  check();
  const version = await encryptNoteVersion(
    owner,
    id,
    crypto.randomUUID(),
    metadata,
    body,
    note.encryptedWrappedNoteKey,
    key,
  );
  check();
  const index = previous
    ? await decryptVaultIndex(previous, owner, key)
    : createEmptyVaultIndex();
  check();
  const next = addVaultIndexEntry(
    index,
    metadataToIndexEntry(id, metadata, body),
  );
  const encrypted = await encryptVaultIndex(next, owner, key);
  check();
  const fingerprint = await captureDigest(previous);
  check();
  const bundle = captureBundle.parse({
    note: { ...note, id },
    version,
    index: encrypted,
    previous: fingerprint,
  });
  const digest = await captureDigest(bundle);
  check();
  return { bundle, digest };
}
