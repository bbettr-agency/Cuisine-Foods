"use client";

import { useEffect, useState } from "react";

/**
 * Google Analytics 4 with its own consent, separate from advertising consent.
 *
 *  - Renders nothing and loads nothing unless NEXT_PUBLIC_GA_MEASUREMENT_ID is set.
 *  - Until the visitor allows statistics, NOTHING from Google is loaded: no script, no
 *    cookie, no request. A small banner asks once and remembers the answer.
 *  - Advertising signals stay denied in Google's consent settings whatever is chosen here;
 *    Meta's advertising choice (cf_ad_consent) is a different question and a different key.
 *  - Events carry page and form-step information only – never anything a visitor typed.
 */
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
export const ANALYTICS_CONSENT_KEY = "cf_analytics_consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function readConsent(): "granted" | "denied" | "unknown" {
  try {
    const v = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : "unknown";
  } catch {
    return "unknown";
  }
}

function load() {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  window.gtag("js", new Date());
  window.gtag("config", GA_ID); // page views, including in-site navigation, are measured by GA4 itself
  const el = document.createElement("script");
  el.async = true;
  el.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(el);
}

/** Sends one GA4 event – only when analytics is configured, allowed and loaded. */
export function trackEvent(name: string, params: Record<string, string | number> = {}) {
  if (!GA_ID || typeof window === "undefined" || !window.gtag || readConsent() !== "granted") return;
  window.gtag("event", name, params);
}

export function Analytics() {
  const [consent, setConsent] = useState<"granted" | "denied" | "unknown" | null>(null); // null until read in the browser
  const [adBannerOpen, setAdBannerOpen] = useState(false);

  useEffect(() => {
    if (!GA_ID) return;
    const c = readConsent();
    setConsent(c);
    if (c === "granted") load();
  }, []);

  // One question at a time: while the advertising banner is on screen, this one waits.
  useEffect(() => {
    if (consent !== "unknown") return;
    const check = () => setAdBannerOpen(Boolean(document.querySelector("[data-ad-consent-banner]")));
    check();
    const timer = window.setInterval(check, 500);
    return () => window.clearInterval(timer);
  }, [consent]);

  if (!GA_ID || consent !== "unknown" || adBannerOpen) return null;

  const choose = (value: "granted" | "denied") => {
    try {
      localStorage.setItem(ANALYTICS_CONSENT_KEY, value);
    } catch {}
    setConsent(value);
    if (value === "granted") load();
  };

  return (
    <div role="dialog" aria-label="Visitor statistics" className="fixed inset-x-3 bottom-[96px] z-[60] mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 shadow-lift sm:inset-x-auto sm:left-4 lg:bottom-4">
      <p className="text-sm leading-relaxed text-ink-soft">
        <span className="font-semibold text-ink">Allow visitor statistics?</span> With your permission we use Google Analytics to see which pages are useful and where our forms can be improved. Your choice does not affect your request.{" "}
        <a href="/privacy-policy#cookies" target="_blank" rel="noopener" className="font-semibold text-ink underline decoration-gold-500 decoration-2 underline-offset-2">Privacy Policy</a>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => choose("granted")} className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-ink/85">
          Allow
        </button>
        <button type="button" onClick={() => choose("denied")} className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-ink/25 px-4 text-sm font-semibold text-ink transition-colors hover:border-ink/55">
          No thanks
        </button>
      </div>
    </div>
  );
}
