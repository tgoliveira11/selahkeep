import { PageLayout } from "@/components/layout/page-layout";

export const metadata = { title: "Capture privacy | SelahKeep" };

export default function CapturePrivacyPage() {
  return (
    <PageLayout width="medium">
      <article className="space-y-5 py-8 text-[var(--foreground)]">
        <h1 className="text-3xl font-semibold tracking-tight">
          SelahKeep Capture privacy
        </h1>
        <p>Updated December 22, 2026</p>
        <p>
          In manual mode, SelahKeep Capture lets you send an assistant response
          from your Mac to your own unlocked vault for review. You choose
          whether to edit, discard or save it.
        </p>
        <h2 className="text-xl font-semibold tracking-tight">
          What stays on your Mac
        </h2>
        <p>
          The extension uses Native Messaging to connect www.selahkeep.com with
          the SelahKeep companion. The companion receives the response from your
          local MCP client. An unclaimed response expires within two minutes.
          The extension passes the text to the review page without storing it.
          The page clears the review when you discard it, leave or lock the
          vault. Your assistant provider may retain its own conversation and
          tool history.
        </p>
        <p>
          If you enable the automatic inbox, the Mac encrypts each submitted
          response before uploading it directly, even while the vault is locked.
          The server retains the encrypted response and protected inbox key
          for import. After storage the companion signals the extension using a fixed
          local marker. This notice carries no response text, account identifier or key.
          While unlocked or on the next unlock, your browser creates the encrypted note and
          clears the pending response. Revoking a device stops new deliveries
          and preserves earlier ones.
        </p>
        <p>
          The extension does not read your other notes, track browsing history,
          sell data, use advertising or send text to analytics. Your personal
          API key stays in macOS Keychain after pairing. It cannot unlock your
          vault.
        </p>
        <h2 className="text-xl font-semibold tracking-tight">
          What reaches SelahKeep
        </h2>
        <p>
          Pairing and authorization use your account identifier, a connection
          identifier, short-lived codes, and a fingerprint of the encrypted
          submission. The native companion authenticates directly with
          SelahKeep. In manual mode, only after you confirm does the site send
          the encrypted note, version and updated encrypted index for storage.
          SelahKeep records security events and operation identifiers. Expired
          operation records are cleaned up in batches during later use.
        </p>
        <h2 className="text-xl font-semibold tracking-tight">Your controls</h2>
        <p>
          Open Capture, choose Show connections and revoke the Mac to end its
          server access. Removing the extension alone does not revoke a key. You
          can remove a remaining local credential in Keychain Access. Manage
          saved notes separately in your vault.
        </p>
      </article>
    </PageLayout>
  );
}
