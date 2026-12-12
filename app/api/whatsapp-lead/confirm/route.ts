import { NextResponse } from "next/server";
import { GHL_LOCATION_ID } from "@/config/ghl-fields";
import { normalisePhone } from "@/lib/quote-validate";
import { readConfirmToken } from "@/lib/whatsapp-confirm";

/**
 * POST /api/whatsapp-lead/confirm — "did GHL really capture that WhatsApp enquiry?"
 *
 * Used only for the Meta Lead event of the WhatsApp popup (config WHATSAPP_META_EVENT).
 * The webhook accepting a request proves delivery, not that the workflow saved it. This
 * route looks the contact up in GHL (read-only) and answers captured:true only when a
 * contact with that email or phone exists AND was created or updated after the submission.
 *
 *  - Needs the proof /api/whatsapp-lead returned for this exact submission.
 *  - Reads only; writes nothing. Logs only status codes.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const API = "https://services.leadconnectorhq.com";
const SKEW_MS = 60 * 1000; // clocks differ a little between this server and GHL
const WAITS_MS = [2000, 3000, 4000]; // the workflow needs a moment; three looks, then give up

const no = () => NextResponse.json({ captured: false });
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return NextResponse.json({ captured: false }, { status: 403 });

  const secret = process.env.GHL_API_TOKEN;
  if (!secret) return no();
  let raw: Record<string, unknown>;
  try {
    raw = await request.json();
  } catch {
    return no();
  }
  const submissionId = text(raw.submissionId, 64);
  const email = text(raw.email, 120).toLowerCase();
  const phone = normalisePhone(text(raw.phone, 30));
  const acceptedAt = readConfirmToken(secret, text(raw.token, 120), submissionId, email, phone);
  if (!submissionId || acceptedAt === null) return no();

  for (const wait of WAITS_MS) {
    await new Promise((r) => setTimeout(r, wait));
    for (const query of [`email=${encodeURIComponent(email)}`, `number=${encodeURIComponent(phone)}`]) {
      try {
        const res = await fetch(`${API}/contacts/search/duplicate?locationId=${GHL_LOCATION_ID}&${query}`, {
          headers: { Authorization: `Bearer ${secret}`, Version: "2021-07-28", Accept: "application/json" },
          signal: AbortSignal.timeout(5000),
          cache: "no-store",
        });
        if (!res.ok) {
          console.error("[whatsapp-confirm] lookup failed", res.status);
          continue;
        }
        const data = (await res.json()) as { contact?: { dateAdded?: string; dateUpdated?: string } | null };
        const touched = Math.max(Date.parse(data.contact?.dateAdded ?? "") || 0, Date.parse(data.contact?.dateUpdated ?? "") || 0);
        if (touched >= acceptedAt - SKEW_MS) return NextResponse.json({ captured: true });
      } catch {
        console.error("[whatsapp-confirm] lookup unreachable");
      }
    }
  }
  return no();
}
