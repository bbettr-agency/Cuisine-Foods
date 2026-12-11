import { NextResponse } from "next/server";
import { GHL_LOCATION_ID } from "@/config/ghl-fields";
import { ATTRIBUTION_KEYS, DEFAULT_TRIGGER_TAG, attributionField, repeatEnquiry, ucoVolume } from "@/config/quote-form";
import { normalisePhone, parsePayload, toGhlCustomFields, validate, type QuotePayload } from "@/lib/quote-validate";
import { attributionLines, sastNow, technicalAlert } from "@/lib/technical-alert";

/**
 * POST /api/quote — the custom multi-step form's server side.
 *
 * It first asks GHL whether the email or phone already belongs to a contact.
 *
 *  - NEW contact: saved with the Contacts API, then the trigger tag is applied,
 *    which starts the existing lead workflow. No opportunity is created here –
 *    the workflow does that, as it does for the official form.
 *  - RETURNING contact: by default nothing is written and the route answers with
 *    the same generic failure as any upstream problem (the form then offers the
 *    official GHL form); the agency gets a technical alert so it is not silent.
 *    With GHL_REPEAT_ENQUIRY_ENABLED=true the enquiry is recorded as a note (details,
 *    time and attribution) and an alert tag is added instead, and the visitor gets
 *    the normal thank-you. See docs/RELIABILITY.md.
 *
 * Rules this route keeps:
 *  - The API token lives only in server environment variables (GHL_API_TOKEN).
 *  - It answers ok:true ONLY when the contact was saved AND the tag was applied.
 *  - It never changes an existing contact's fields, tags, owner or opportunities
 *    (the repeat-enquiry path only adds a note and one alert tag).
 *  - It never logs customer details – only step names and HTTP status codes.
 *  - Without a token (previews, before go-live) it refuses honestly (503).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API = "https://services.leadconnectorhq.com";
const MIN_FILL_MS = 4000; // a human cannot complete three steps faster than this
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>(); // best-effort, per server instance
const delivered = new Map<string, number>(); // submission ids already accepted (duplicate-click / retry guard)
const JUST_CREATED_MS = 10 * 60 * 1000; // a "returning" contact this new is the same enquiry being retried

/** GHL matches duplicates on email, then phone – so we look up both. Returns the contact id, false, or null if the lookup failed. */
type Found = { id: string; dateAdded?: string; tags?: string[] };
async function findContact(token: string, email: string, phone: string): Promise<Found | false | null> {
  for (const query of [`email=${encodeURIComponent(email)}`, `number=${encodeURIComponent(phone)}`]) {
    const res = await ghl(token, "GET", `/contacts/search/duplicate?locationId=${GHL_LOCATION_ID}&${query}`);
    if (!res.ok) {
      console.error("[quote] duplicate lookup failed", res.status);
      return null;
    }
    const data = (await res.json()) as { contact?: Partial<Found> | null };
    if (data.contact?.id) return { id: data.contact.id, dateAdded: data.contact.dateAdded, tags: data.contact.tags };
  }
  return false;
}

/** A returning contact's new enquiry, as plain text for the note on their record. */
function enquiryNote(p: QuotePayload, phone: string, attribution: Record<string, string>): string {
  const lines = attributionLines(attribution);
  return [
    `NEW WEBSITE ENQUIRY – ${p.service === "collect" ? "used oil collection" : "bulk oil quote"}`,
    `Received: ${sastNow()}`,
    `Business: ${p.businessName} (${p.businessType})`,
    `Contact given: ${p.firstName} · ${phone} · ${p.email}`,
    `Oil type: ${p.oilType}`,
    `${p.service === "collect" ? "Used oil per month" : "Monthly volume"}: ${p.volume}`,
    `Location: ${[p.province, p.region, p.area].filter(Boolean).join(" > ").replace(/[\u2060\u200b]/g, "")}`,
    ...(lines ? ["Attribution of this enquiry:", lines] : []),
    "Sent through the website form by an existing contact. Their saved fields and tags were not changed.",
  ].join("\n");
}

/** Keeps only the allow-listed attribution keys, as short plain strings. */
function cleanAttribution(input: unknown): Record<string, string> {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of ATTRIBUTION_KEYS) {
    const value = src[key];
    if (typeof value === "string" && value.trim()) out[key] = value.replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  }
  return out;
}

const fail = (status: number, code: string, extra?: object) => NextResponse.json({ ok: false, code, ...extra }, { status });

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

async function ghl(token: string, method: "GET" | "POST", path: string, body?: unknown) {
  return fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
}

/**
 * GET /api/quote — configuration self-check. Creates nothing and returns no secret:
 * only whether a token is configured here and whether GHL accepts it, using one
 * read-only lookup of an address that cannot exist (.invalid is a reserved domain).
 */
export async function GET(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(`check:${ip}`)) return fail(429, "rate_limited");
  const token = process.env.GHL_API_TOKEN;
  if (!token) return NextResponse.json({ configured: false, ghl: "not_checked" });
  try {
    const res = await ghl(token, "GET", `/contacts/search/duplicate?locationId=${GHL_LOCATION_ID}&email=${encodeURIComponent("config-check@cuisinefoods.invalid")}`);
    return NextResponse.json({ configured: true, ghl: res.ok ? "ok" : `rejected_${res.status}` });
  } catch {
    return NextResponse.json({ configured: true, ghl: "unreachable" });
  }
}

export async function POST(request: Request) {
  // Same-origin only: the form posts from this site, nothing else should.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return fail(403, "forbidden");

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return fail(429, "rate_limited");

  let raw: Record<string, unknown>;
  try {
    raw = await request.json();
  } catch {
    return fail(400, "invalid");
  }

  // Spam traps: a hidden field people never see, and a minimum time on the form.
  if (typeof raw.website === "string" && raw.website.length > 0) return fail(400, "rejected");
  if (typeof raw.elapsedMs !== "number" || raw.elapsedMs < MIN_FILL_MS) return fail(400, "rejected");

  // Duplicate click / retry of a submission this server already accepted: confirm, do not resend.
  const submissionId = typeof raw.submissionId === "string" ? raw.submissionId.slice(0, 64) : "";
  const now = Date.now();
  for (const [id, t] of delivered) if (now - t > WINDOW_MS) delivered.delete(id);
  if (submissionId && delivered.has(submissionId)) return NextResponse.json({ ok: true, duplicate: true });
  const accepted = () => {
    if (submissionId) delivered.set(submissionId, now);
    return NextResponse.json({ ok: true });
  };

  const payload = parsePayload(raw);
  const errors = validate(payload);
  if (Object.keys(errors).length > 0) return fail(400, "invalid", { errors });

  const token = process.env.GHL_API_TOKEN;
  const tag = process.env.GHL_TRIGGER_TAG || DEFAULT_TRIGGER_TAG;
  const ucoFieldId = process.env.GHL_FIELD_UCO_VOLUME || ucoVolume.id;
  // Not connected yet: say so – never pretend.
  if (!token) return fail(503, "not_configured");

  const phone = normalisePhone(payload.phone);
  // ONE multi-line field for campaign attribution (created in GHL; env var can override the ID).
  const attributionFieldId = process.env.GHL_FIELD_ATTRIBUTION || attributionField.id;
  const attribution = cleanAttribution(raw.attribution);

  try {
    // 1) Is this person already in GHL?
    const existing = await findContact(token, payload.email, phone);
    if (existing === null) {
      await technicalAlert("quote", "duplicate lookup");
      return fail(502, "upstream");
    }
    if (existing) {
      // The same enquiry arriving again (retry after a lost response, or a second server
      // instance): the contact was created by this form minutes ago and its lead workflow
      // has already started. Confirm it; do not record or announce it a second time.
      const age = existing.dateAdded ? now - Date.parse(existing.dateAdded) : Infinity;
      if (age >= 0 && age < JUST_CREATED_MS && existing.tags?.includes(tag)) return accepted();
      // Returning contact. Until the repeat-enquiry path is switched on, write nothing and answer
      // with the same generic failure as any upstream problem (the form offers the GHL form).
      if (!repeatEnquiry.enabled) {
        await technicalAlert("quote", "returning contact sent to the standard form (repeat enquiries are off)");
        return fail(502, "upstream");
      }
      // Approved path: record the enquiry as a note, then add the alert tag. Nothing else on
      // the contact changes, and the lead workflows are not started again. The note comes first,
      // so the enquiry is on the record even if the tag (the rep's alert) then fails.
      const noted = await ghl(token, "POST", `/contacts/${existing.id}/notes`, { body: enquiryNote(payload, phone, attribution) });
      if (!noted.ok) {
        console.error("[quote] repeat-enquiry note failed", noted.status);
        await technicalAlert("quote", "repeat-enquiry note", noted.status);
        return fail(502, "upstream");
      }
      const alerted = await ghl(token, "POST", `/contacts/${existing.id}/tags`, { tags: [repeatEnquiry.tag] });
      if (!alerted.ok) {
        console.error("[quote] repeat-enquiry tag failed", alerted.status);
        await technicalAlert("quote", "repeat-enquiry tag (note saved, rep not alerted)", alerted.status);
        return fail(502, "upstream");
      }
      return accepted();
    }

    // 2) Save the new contact WITH all custom fields in one call, so every answer is on the
    //    contact before the workflows start. "Business Name" goes to last name, as the official form does.
    const customFields = toGhlCustomFields(payload, ucoFieldId);
    if (attributionFieldId && Object.keys(attribution).length > 0) {
      // One "key: value" per line, in the documented order, capped well inside the field's size.
      customFields.push({ id: attributionFieldId, field_value: attributionLines(attribution) });
    }
    const saved = await ghl(token, "POST", "/contacts/upsert", {
      locationId: GHL_LOCATION_ID,
      firstName: payload.firstName,
      lastName: payload.businessName,
      email: payload.email,
      phone,
      source: payload.service === "collect" ? "Website form – used oil collection" : "Website form – bulk oil quote",
      customFields,
    });
    if (!saved.ok) {
      console.error("[quote] contact save failed", saved.status);
      await technicalAlert("quote", "contact save", saved.status);
      return fail(502, "upstream");
    }
    const data = (await saved.json()) as { contact?: { id?: string } };
    const id = data.contact?.id;
    if (!id) {
      console.error("[quote] contact save returned no id");
      await technicalAlert("quote", "contact save returned no id");
      return fail(502, "upstream");
    }

    // 3) Only now – after the save succeeded – apply the trigger tag. This starts both entry
    //    workflows, whose routing conditions read the fields saved in step 2.
    const tagged = await ghl(token, "POST", `/contacts/${id}/tags`, { tags: [tag] });
    if (!tagged.ok) {
      console.error("[quote] tag apply failed", tagged.status);
      await technicalAlert("quote", "trigger tag (contact saved, workflow not started)", tagged.status);
      return fail(502, "upstream");
    }

    return accepted();
  } catch {
    console.error("[quote] request to GHL failed or timed out");
    await technicalAlert("quote", "GHL unreachable or timed out");
    return fail(502, "upstream");
  }
}
