"use client";

import { useEffect, useState } from "react";
import { metaPixel } from "@/config/quote-form";

type Fbq = (...args: unknown[]) => void;
declare global {
  interface Window {
    fbq?: Fbq;
  }
}

const CONSENT_KEY = "cf_ad_consent";
const CONSENT_EVENT = "cf-ad-consent-change";
type Consent = "granted" | "denied" | "unknown";

function readConsent(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : "unknown";
  } catch {
    return "unknown";
  }
}

/** May the pixel run for this visitor? An explicit choice always wins. */
function pixelAllowed(): boolean {
  const choice = readConsent();
  if (choice !== "unknown") return choice === "granted";
  if (metaPixel.consentMode !== "none") return false; // banner mode: wait for "Allow"
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl !== true;
}

/**
 * MetaPixel — the existing Cuisine Foods pixel, mounted ONCE in the root layout so it
 * covers every page.
 *
 *  - Renders nothing unless the pixel is enabled for this build (see next.config.js).
 *  - Banner mode (default): until the visitor chooses Allow, NOTHING from Meta is loaded –
 *    no script, no cookie, no event. A small banner asks once and remembers the answer.
 *  - Banner-free mode (config metaPixel.consentMode, prepared and off): no banner; the pixel
 *    loads unless the visitor turned tracking off or the browser sends Global Privacy Control.
 *  - The pixel is initialised once per browser tab and sends exactly ONE PageView per page:
 *    we send the first one when it starts; Meta's own code sends one for each in-site
 *    navigation. (Meta drops any further PageView sent by hand in the same tab, so the
 *    in-site ones must be left to its history-change handler.)
 */
export function MetaPixel() {
  const [consent, setConsent] = useState<Consent | null>(null); // null until read in the browser

  useEffect(() => {
    const read = () => setConsent(readConsent());
    read();
    window.addEventListener(CONSENT_EVENT, read); // the Privacy Policy control changed the choice
    return () => window.removeEventListener(CONSENT_EVENT, read);
  }, []);

  useEffect(() => {
    if (!metaPixel.enabled || consent === null) return;
    if (!pixelAllowed()) {
      window.fbq?.("consent", "revoke"); // turned off after it had loaded: Meta's code stops sending
      return;
    }
    if (!window.fbq) {
      type Queue = Fbq & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; push: unknown; loaded: boolean; version: string };
      const fbq = function (...args: unknown[]) {
        if (fbq.callMethod) fbq.callMethod(...args);
        else fbq.queue.push(args);
      } as Queue;
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = "2.0";
      fbq.queue = [];
      window.fbq = fbq;
      (window as unknown as { _fbq?: Fbq })._fbq = fbq;
      const el = document.createElement("script");
      el.async = true;
      el.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(el);
      fbq("init", metaPixel.id);
      fbq("track", "PageView");
    } else {
      window.fbq("consent", "grant"); // turned back on in the Privacy Policy
    }
  }, [consent]);

  if (!metaPixel.enabled || metaPixel.consentMode === "none" || consent !== "unknown") return null;

  const choose = (value: "granted" | "denied") => {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {}
    setConsent(value);
  };

  return (
    <div
      role="dialog"
      data-ad-consent-banner
      aria-label="Advertising measurement"
      className="fixed inset-x-3 bottom-[96px] z-[60] mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 shadow-lift sm:inset-x-auto sm:left-4 lg:bottom-4"
    >
      <p className="text-sm leading-relaxed text-ink-soft">
        <span className="font-semibold text-ink">Help us measure our adverts?</span> With your permission we use the Meta Pixel to see which adverts lead to enquiries and to show our adverts to people who have visited this website. Your choice does not affect your request.{" "}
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

/**
 * Sends the Lead event – call ONLY after the server confirmed the contact was
 * saved AND the trigger tag applied. Does nothing unless the visitor allowed
 * measurement (the pixel only exists then). `eventId` makes it idempotent: the
 * same id is never sent twice from this tab, and Meta de-duplicates on it too.
 */
export function trackLead(eventId: string, service: string) {
  if (!metaPixel.enabled || typeof window === "undefined" || !window.fbq || !pixelAllowed()) return;
  const key = `cf_lead_${eventId}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  window.fbq("track", "Lead", { content_name: service }, { eventID: eventId });
}

/**
 * WhatsApp popup: a "Contact" event, sent only after the server confirmed the details
 * were delivered, only where the pixel is already running with the visitor's consent,
 * and once per submission. It is NOT the quote form's Lead event and carries no
 * personal details.
 */
export function trackWhatsAppContact(eventId: string) {
  if (!metaPixel.enabled || typeof window === "undefined" || !window.fbq || !pixelAllowed()) return;
  const key = `cf_wa_${eventId}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  window.fbq("track", "Contact", { content_name: "whatsapp" }, { eventID: eventId });
}

/**
 * WhatsApp popup, once WHATSAPP_META_EVENT is "Lead": the standard Lead event. Call it ONLY
 * after /api/whatsapp-lead/confirm answered captured:true. Same consent rule as above;
 * de-duplicated on the submission ID (here and, through eventID, at Meta) – a later,
 * separate enquiry has its own ID and sends its own Lead.
 */
export function trackWhatsAppLead(eventId: string) {
  if (!metaPixel.enabled || typeof window === "undefined" || !window.fbq || !pixelAllowed()) return;
  const key = `cf_wa_${eventId}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  window.fbq("track", "Lead", { content_name: "whatsapp" }, { eventID: eventId });
}

/**
 * ResetAdChoice — the advertising-tracking control on the Privacy Policy page. It shows the
 * visitor's current setting and lets them turn the Meta Pixel on or off at any time. The
 * choice is remembered in this browser and applies immediately.
 */
export function ResetAdChoice() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => setOn(pixelAllowed()), []);
  if (!metaPixel.enabled || on === null) return null;
  const choose = (value: "granted" | "denied") => {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {}
    setOn(value === "granted");
    window.dispatchEvent(new Event(CONSENT_EVENT));
  };
  const btn = "inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink/25 px-5 text-sm font-semibold text-ink transition-colors hover:border-ink/55";
  return (
    <div className="mt-5">
      <p role="status" className="text-sm text-ink-soft">
        Advertising tracking in this browser is currently <span className="font-semibold text-ink">{on ? "on" : "off"}</span>.
      </p>
      <p className="mt-3">
        {on ? (
          <button type="button" onClick={() => choose("denied")} className={btn}>Turn advertising tracking off</button>
        ) : (
          <button type="button" onClick={() => choose("granted")} className={btn}>Turn advertising tracking on</button>
        )}
      </p>
    </div>
  );
}
