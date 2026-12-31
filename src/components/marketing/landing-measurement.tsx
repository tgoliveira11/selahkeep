"use client";

import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

import {
  measurementPath,
  publicHome as home,
} from "@/lib/marketing/measurement";
const preference = "selahkeep.public-page-count.v1";

function eligible() {
  return (
    location.href === home &&
    navigator.doNotTrack !== "1" &&
    !("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
  );
}

export function LandingMeasurement() {
  const { status } = useSession();
  const [choice, setChoice] = useState<string | null>(null);
  const sent = useRef(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (status !== "unauthenticated" || !eligible()) return;
    function sync() {
      try {
        setChoice(localStorage.getItem(preference) ?? "ask");
      } catch {
        setChoice("ask");
      }
    }
    const frame = requestAnimationFrame(sync);
    window.addEventListener("storage", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("storage", sync);
    };
  }, [status]);

  useEffect(() => {
    if (
      status !== "unauthenticated" ||
      choice !== "yes" ||
      sent.current ||
      !eligible()
    )
      return;
    setActive(true);
    const stop = () => setActive(false);
    const timer = window.setTimeout(stop, 8000);
    window.addEventListener("hashchange", stop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", stop);
    };
  }, [choice, status]);

  if (!choice || status !== "unauthenticated") return null;
  function choose(value: string) {
    try {
      localStorage.setItem(preference, value);
    } catch {
      /* This visit only. */
    }
    setChoice(value);
  }

  return (
    <aside
      aria-label="Optional analytics"
      className="border-t border-[var(--border)] py-6 text-sm"
    >
      {active && choice === "yes" && (
        <iframe
          hidden
          title="Public page count"
          src={measurementPath}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          onLoad={(event) => {
            if (!eligible() || sent.current) return;
            sent.current = true;
            event.currentTarget.contentWindow?.postMessage("count", "*");
          }}
        />
      )}
      <p>
        May we count visits to this public homepage? Google Analytics receives a
        page view and network information, including your IP address, in an
        isolated frame. We keep your choice in this browser. Your account and
        vault are excluded.
      </p>
      <div className="mt-3 flex gap-5 text-[var(--primary)]">
        {choice !== "yes" && (
          <button type="button" onClick={() => choose("yes")}>
            Allow analytics
          </button>
        )}
        {choice !== "no" && (
          <button type="button" onClick={() => choose("no")}>
            {choice === "yes" ? "Turn off analytics" : "Decline"}
          </button>
        )}
        {choice === "no" && <span>Analytics off</span>}
      </div>
    </aside>
  );
}
