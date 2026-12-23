import Link from "next/link";

const store =
  "https://chromewebstore.google.com/detail/selahkeep-capture/jlmfhmbefoolahhkcmfmogdmiifmmafg";
const source = "https://github.com/tgoliveira11/selahkeep";
const linkStyle =
  "font-medium text-[var(--primary)] underline underline-offset-4";

export function CaptureSetupGuide() {
  return (
    <article className="mx-auto max-w-3xl space-y-7 text-[var(--foreground)]">
      <header className="space-y-3">
        <p className="text-sm font-medium text-[var(--primary)]">
          Brave on macOS · Codex
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Set up AI Capture
        </h1>
        <p>
          Send a Codex response to your own vault. Manual mode lets you review
          it before saving. The Capture tool cannot read your notes or check
          whether you saved the response.
        </p>
        <Link
          href="/capture"
          prefetch={false}
          className="inline-flex rounded-lg bg-[var(--primary-solid)] px-4 py-2 text-sm font-medium text-[var(--on-primary)]"
        >
          Open AI Capture
        </Link>
        <p>
          For automatic delivery, update the Mac companion, unlock your vault
          and open AI Capture. Choose Automatic encrypted inbox and Enable
          automatic inbox. Reload SelahKeep and restart Codex. A stored receipt
          means your response is encrypted on the server. With extension 0.2.0
          and the updated companion, it appears in an open vault automatically.
          Otherwise it imports on unlock. Choose Check inbox if you missed a
          delivery. Only one account can receive automatic submissions from this
          Mac at a time.
        </p>
      </header>
      <ol className="list-decimal space-y-6 pl-6 marker:font-semibold marker:text-[var(--primary)]">
        <li className="space-y-2 pl-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Install the extension in Brave
          </h2>
          <p>
            Use the Brave profile where you sign in to SelahKeep. Open{" "}
            <a
              href={store}
              target="_blank"
              rel="noreferrer"
              className={linkStyle}
            >
              SelahKeep Capture in the Chrome Web Store
            </a>{" "}
            and choose Add to Brave. If the listing is unavailable, wait for
            approval. The store version works with developer mode off.
          </p>
        </li>
        <li className="space-y-2 pl-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Connect Codex on your Mac
          </h2>
          <p>
            The extension needs a local companion. Install Brave in
            Applications, Xcode Command Line Tools, Node.js 24, npm and the
            Codex CLI. In Terminal, from a verified copy of the{" "}
            <a
              href={source}
              target="_blank"
              rel="noreferrer"
              className={linkStyle}
            >
              SelahKeep repository
            </a>
            , run the first command once. If you already have the companion, run
            only the second.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border-2)] p-4 text-sm">
            <code>{`sh packages/selahkeep-capture-mcp/install-mac.sh
codex mcp get selahkeep_capture`}</code>
          </pre>
          <p>
            Check that Codex lists the local MCP server. With the store version,
            skip the installer’s instruction to load an unpacked extension.
            Start a new Codex session.
          </p>
        </li>
        <li className="space-y-2 pl-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Pair once per account
          </h2>
          <p>
            Sign in at www.selahkeep.com, unlock your vault and open Account →
            AI Capture → Open AI Capture. Check the account and choose{" "}
            <strong>Pair this Mac</strong>. SecureAuth issues the credential and
            the companion keeps it in macOS Keychain. Never paste a key into
            chat.
          </p>
          <p>
            The updated Mac companion checks the local pairing for a preview
            without reading your API key. macOS may ask for Keychain access when
            you save a note or manage a connection. Enter your password only in
            a trusted macOS prompt for an action you started.
          </p>
        </li>
        <li className="space-y-2 pl-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Save your first note
          </h2>
          <p>After a reply you want to keep, try this request.</p>
          <blockquote className="border-l-2 border-[var(--primary)] pl-4">
            Save your last response as a new SelahKeep note using
            selahkeep_capture.
          </blockquote>
          <p>
            In manual mode, within two minutes, choose{" "}
            <strong>Receive response</strong> in AI Capture. Check the
            destination and text, edit the title and choose{" "}
            <strong>Save new note</strong> or Discard. The browser encrypts the
            note before upload. Verify the result in All notes.
          </p>
        </li>
      </ol>
      <details className="rounded-xl border border-[var(--border-2)] p-4">
        <summary className="cursor-pointer font-medium">
          Missing response or changing Macs?
        </summary>
        <p className="mt-3">
          Check the Brave profile, unlocked account and MCP registration. If the
          offer expired, ask Codex to send it again. If a save was interrupted,
          use Retry same save before requesting another copy.
        </p>
        <p className="mt-3">
          In AI Capture, choose Show connections and revoke the old Mac.
          Removing the extension alone leaves the credential active.
        </p>
        <Link href="/capture-privacy" prefetch={false} className={linkStyle}>
          Capture privacy
        </Link>
      </details>
    </article>
  );
}
