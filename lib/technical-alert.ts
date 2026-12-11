/**
 * Technical alerts for Bbettr Agency (server only).
 *
 * When a website enquiry could not be handed to GHL, the route calls this with the
 * route name, the step that failed and the HTTP status – nothing a visitor typed.
 * The alert is POSTed to ALERT_WEBHOOK_URL (an inbound webhook that emails the
 * agency; see docs/RELIABILITY.md). Without that variable it does nothing.
 *
 *  - Never throws and never delays a response by more than three seconds.
 *  - At most one alert per route + step every ten minutes per server instance,
 *    so an outage does not flood the inbox.
 */
const QUIET_MS = 10 * 60 * 1000;
const lastSent = new Map<string, number>();

export async function technicalAlert(route: "quote" | "whatsapp-lead", step: string, status?: number): Promise<void> {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const key = `${route}:${step}`;
  const now = Date.now();
  if (now - (lastSent.get(key) ?? 0) < QUIET_MS) return;
  lastSent.set(key, now);
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "website_technical_alert",
        source: "website",
        route,
        step,
        status: status ?? null,
        summary: `Website ${route} failed at "${step}"${status ? ` (HTTP ${status})` : ""}. An enquiry may not have reached GHL.`,
        time: sastNow(),
      }),
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
  } catch {
    console.error("[alert] could not deliver a technical alert");
  }
}

/** Date and time in South Africa, e.g. "2026-12-11 10:12 SAST". */
export function sastNow(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")} SAST`;
}

/** Attribution as it is written to GHL: one "key: value" per line, in the documented order. */
export function attributionLines(attribution: Record<string, string>): string {
  return Object.entries(attribution).map(([k, v]) => `${k}: ${v}`).join("\n").slice(0, 1500);
}
