import { LandingMeasurement } from "@/components/marketing/landing-measurement";
import { measurementId } from "@/lib/marketing/measurement";
import { homeCopy as copy } from "@/lib/marketing/home-copy";
import { PageLayout } from "@/components/layout/page-layout";
import { PublicCtaButtons } from "@/components/marketing/public-cta-buttons";
import { VaultIllustration } from "@/components/marketing/vault-illustration";
import { SampleNotebook } from "@/components/marketing/sample-notebook";
import "./showcase.css";

export const metadata = {
  alternates: { canonical: "https://www.selahkeep.com/" },
  verification: { google: "CGrtJLkTJuO0CY6OC_WCBiYKV1rCmz2hu1KSnECkFQo" },
};

export default function HomePage() {
  const capture =
    process.env.SELAHKEEP_CAPTURE_ENABLED === "true" &&
    process.env.AUTH_API_KEYS_ENABLED === "true";
  return (
    <PageLayout width="marketing" className="showcase">
      <section className="opening" aria-labelledby="home-hero-heading">
        <div>
          <h1 className="edition" id="home-hero-heading">
            {copy.hero.title}
          </h1>
          <p className="headline">
            Write it down.
            <br />
            <em>Keep it yours.</em>
          </p>
          <p className="intro">{copy.hero.subtitle}</p>
          <PublicCtaButtons className="flex flex-wrap items-center gap-3" />
          <p className="proof">{copy.hero.reassurance}</p>
          {capture && (
            <a className="capture-link" href="#mcp">
              Save replies with Capture MCP{" "}
              <span aria-hidden="true">↓</span>
            </a>
          )}
        </div>
        <VaultIllustration />
      </section>
      <nav className="chapter-nav" aria-label="Explore SelahKeep">
        {["Notebook", "Features", "Security", "Privacy"].map((item, i) => (
          <a key={item} href={"#" + item.toLowerCase()}>
            <span>0{i + 1}</span>
            {item}
            <b aria-hidden="true">↓</b>
          </a>
        ))}
      </nav>
      <section id="notebook" className="spread">
        <div>
          <div className="edition">Interactive preview</div>
          <h2>
            From a memory
            <br /> to a <em>plan.</em>
          </h2>
          <p>
            Start with a journal entry. Pull out the next steps and follow them
            on a board.
          </p>
          <p>
            Try it here. Check an item in the sample checklist, then switch to
            Board to see what moved.
          </p>
        </div>
        <SampleNotebook />
      </section>
      <section id="features" className="chapter">
        <div className="edition">Inside the vault</div>
        <h2>{copy.features.heading}</h2>
        <div className="field-grid">
          {copy.features.cards.map((card, i) => (
            <article key={card.title}>
              <span className="edition">0{i + 1}</span>
              <h3>{card.title}</h3>
              <p>{card.description}</p>
            </article>
          ))}
        </div>
      </section>
      {capture && (
        <section
          id="mcp"
          className="capture-band"
          aria-labelledby="capture-name"
        >
          <div>
            <div className="edition" id="capture-name">SelahKeep Capture MCP</div>
            <h2>
              From Codex to <em>your vault.</em>
            </h2>
            <p>
              Ask Codex to save a reply as a new encrypted note. Capture can’t
              list, read or edit your existing notes.
            </p>
            <a
              className="capture-link"
              href="https://github.com/tgoliveira11/selahkeep/blob/main/docs/CAPTURE_MCP.md"
            >
              Set up Capture on Mac with Brave <span aria-hidden="true">↗</span>
            </a>
            <a className="capture-link" href="https://www.tgoliveira11.tech/consulting/security-and-privacy" target="_blank" rel="noopener noreferrer">Privacy engineering consulting ↗</a>
          </div>
          <div className="capture-example">
            <div className="edition">Example request</div>
            <blockquote>
              “Save that weekly reflection as a note in SelahKeep.”
            </blockquote>
            <p>
              Review it first or turn on automatic delivery. Your Mac encrypts
              the reply before upload. If your vault is locked, the note appears
              when you unlock it.
            </p>
            <a className="capture-link" href="/capture-privacy">
              How Capture protects your notes <span aria-hidden="true">→</span>
            </a>
          </div>
        </section>
      )}
      <section id="security" className="spread">
        <div>
          <div className="edition">Two layers of protection</div>
          <h2>{copy.security.heading}</h2>
        </div>
        <div>
          {copy.security.body.map((text, i) => (
            <p className="rule" key={i}>
              {text}
            </p>
          ))}
        </div>
      </section>
      <section
        id="privacy"
        className="chapter"
        aria-labelledby="privacy-heading"
      >
        <div className="edition">Field notes</div>
        <h2 id="privacy-heading">{copy.privacy.heading}</h2>
        {[
          ["Who can read my notes?", copy.privacy.body.slice(0, 2)],
          [
            "What happens to audio and private content?",
            copy.privacy.body.slice(2, 4),
          ],
          ["Can a password reset unlock my vault?", copy.privacy.body.slice(4)],
          [copy.account.heading, copy.account.body],
          [
            "What’s still on the roadmap?",
            [copy.deferred.heading, copy.deferred.badge, copy.deferred.body],
          ],
        ].map(([question, answers]) => (
          <details key={String(question)}>
            <summary>{question}</summary>
            {Array.isArray(answers) &&
              answers.map((text) => <p key={text}>{text}</p>)}
          </details>
        ))}
      </section>
      <section className="closing">
        <h2>{copy.finalCta.heading}</h2>
        <p>{copy.finalCta.subtitle}</p>
        <PublicCtaButtons />
      </section>
      {measurementId() && <LandingMeasurement />}
    </PageLayout>
  );
}
