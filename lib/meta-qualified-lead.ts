import { createHash } from "node:crypto";
import { GHL_LOCATION_ID } from "@/config/ghl-fields";
import { attributionField } from "@/config/quote-form";
import { metaConversions as cfg } from "@/config/meta-conversions";

/**
 * Core of the qualified-lead feedback: given a GHL contact id, confirm the contact
 * really converted, then send exactly one QualifiedLead event to Meta.
 *
 * Nothing about the customer is taken from the caller – only the contact id. Every
 * detail is read from GHL here, so a forged request cannot inject data.
 */
export type QlResult =
  | { ok: true; status: 200; code: "sent" | "duplicate"; test: boolean }
  | { ok: false; status: number; code: string };

export type QlEnv = {
  ghlToken: string;
  metaToken: string;
  testEventCode?: string; // when set, Meta treats the event as a test event
  live: boolean; // must be true to send WITHOUT a test code
  actionSource: string;
  ghlBase: string;
  metaBase: string;
  graphVersion: string;
};

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const norm = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");

type Json = Record<string, unknown>;

async function ghl(env: QlEnv, method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
  return fetch(`${env.ghlBase}${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.ghlToken}`, Version: "2021-07-28", "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
}

/** Reads fbclid / fbc / fbp from GHL's own tracking, else from our "Website attribution" text field. */
function clickData(contact: Json): { fbc?: string; fbp?: string } {
  const sources = [contact.attributionSource, contact.lastAttributionSource].filter(Boolean) as Json[];
  let fbc = "";
  let fbp = "";
  let fbclid = "";
  for (const s of sources) {
    fbc ||= typeof s.fbc === "string" ? s.fbc : "";
    fbp ||= typeof s.fbp === "string" ? s.fbp : "";
    fbclid ||= typeof s.fbclid === "string" ? s.fbclid : "";
  }
  const fields = (Array.isArray(contact.customFields) ? contact.customFields : []) as Json[];
  const text = fields.find((f) => f.id === attributionField.id)?.value;
  if (typeof text === "string") {
    for (const line of text.split("\n")) {
      const [k, ...rest] = line.split(": ");
      const v = rest.join(": ").trim();
      if (k === "fbc") fbc ||= v;
      if (k === "fbp") fbp ||= v;
      if (k === "fbclid") fbclid ||= v;
    }
  }
  // Meta's documented shape for a click id built from fbclid: fb.1.<time the click id was seen, ms>.<fbclid>.
  // The contact was created when the visitor submitted the enquiry, which is when we saw it.
  if (!fbc && fbclid) {
    const seen = Date.parse(String(contact.dateAdded ?? ""));
    if (!Number.isNaN(seen)) fbc = `fb.1.${seen}.${fbclid}`;
  }
  return { fbc: fbc || undefined, fbp: fbp || undefined };
}

export async function sendQualifiedLead(contactId: string, env: QlEnv, now = Date.now()): Promise<QlResult> {
  const test = !!env.testEventCode;
  // Real customer data is only sent when explicitly switched on.
  if (!test && !env.live) return { ok: false, status: 503, code: "not_enabled" };

  // 1) The contact, as GHL holds it.
  const cRes = await ghl(env, "GET", `/contacts/${encodeURIComponent(contactId)}`);
  if (cRes.status === 404 || cRes.status === 400) return { ok: false, status: 404, code: "contact_not_found" };
  if (!cRes.ok) return { ok: false, status: 502, code: "ghl_unavailable" };
  const contact = ((await cRes.json()) as { contact?: Json }).contact;
  if (!contact) return { ok: false, status: 404, code: "contact_not_found" };

  const tags = (Array.isArray(contact.tags) ? contact.tags : []).map(norm);
  // Already sent for this customer (tag removed and re-applied, webhook retry, …): confirm, do not resend.
  if (tags.includes(cfg.sentTag)) return { ok: true, status: 200, code: "duplicate", test };
  if (!tags.includes(cfg.triggerTag)) return { ok: false, status: 409, code: "not_tagged" };

  // 2) Did they genuinely convert in a real sales pipeline?
  const [oRes, pRes] = await Promise.all([
    ghl(env, "GET", `/opportunities/search?location_id=${GHL_LOCATION_ID}&contact_id=${encodeURIComponent(contactId)}&limit=100`),
    ghl(env, "GET", `/opportunities/pipelines?locationId=${GHL_LOCATION_ID}`),
  ]);
  if (!oRes.ok || !pRes.ok) return { ok: false, status: 502, code: "ghl_unavailable" };
  const opps = (((await oRes.json()) as { opportunities?: Json[] }).opportunities ?? []) as Json[];
  const pipelines = (((await pRes.json()) as { pipelines?: { id: string; stages?: { id: string; name: string }[] }[] }).pipelines ?? []);
  const stageName = new Map<string, string>();
  for (const p of pipelines) for (const s of p.stages ?? []) stageName.set(s.id, s.name);

  const wonTimes: number[] = [];
  for (const o of opps) {
    if (!(cfg.salesPipelineIds as readonly string[]).includes(String(o.pipelineId))) continue;
    const byStatus = o.status === "won";
    const byStage = cfg.wonStagePattern.test(stageName.get(String(o.pipelineStageId)) ?? "");
    if (!byStatus && !byStage) continue;
    // The real moment it was won: when the status became Won, else when the card entered the Won stage.
    const t = Date.parse(String(byStatus ? o.lastStatusChangeAt : o.lastStageChangeAt));
    if (!Number.isNaN(t)) wonTimes.push(t);
  }
  if (wonTimes.length === 0) return { ok: false, status: 422, code: "not_converted" };
  const wonAt = Math.min(...wonTimes); // first conversion – one customer, one event

  // Never re-date an old conversion to slip it past Meta's limit.
  if (wonAt > now + 5 * 60 * 1000) return { ok: false, status: 422, code: "bad_conversion_time" };
  if (now - wonAt > cfg.maxEventAgeDays * 24 * 60 * 60 * 1000) return { ok: false, status: 422, code: "conversion_too_old" };

  // 3) Matching data – hashed here, never logged.
  const email = norm(contact.email);
  const phone = String(contact.phone ?? "").replace(/\D/g, "");
  if (!email && !phone) return { ok: false, status: 422, code: "no_match_data" };
  const { fbc, fbp } = clickData(contact);
  const user_data: Json = {
    ...(email ? { em: [sha256(email)] } : {}),
    ...(phone ? { ph: [sha256(phone)] } : {}),
    ...(norm(contact.firstName) ? { fn: [sha256(norm(contact.firstName))] } : {}),
    ...(norm(contact.lastName) ? { ln: [sha256(norm(contact.lastName))] } : {}),
    country: [sha256(norm(contact.country) || "za")],
    external_id: [sha256(contactId)],
    ...(fbc ? { fbc } : {}),
    ...(fbp ? { fbp } : {}),
  };

  const event = {
    event_name: cfg.eventName,
    event_time: Math.floor(wonAt / 1000),
    event_id: `ql_${contactId}`, // stable per customer, so a repeat can never be a new conversion
    action_source: env.actionSource,
    user_data,
    custom_data: { conversion_type: "converted_customer" },
  };

  const mRes = await fetch(`${env.metaBase}/${env.graphVersion}/${cfg.datasetId}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // The access token travels in the body, not the URL, so it cannot end up in request logs.
    body: JSON.stringify({ data: [event], access_token: env.metaToken, ...(test ? { test_event_code: env.testEventCode } : {}) }),
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  if (!mRes.ok) {
    console.error("[meta-ql] Meta rejected the event", mRes.status);
    return { ok: false, status: 502, code: "meta_rejected" };
  }

  // 4) Record that this customer has been sent. If this write fails we say so, so it is visible.
  const tRes = await ghl(env, "POST", `/contacts/${encodeURIComponent(contactId)}/tags`, { tags: [cfg.sentTag] });
  if (!tRes.ok) {
    console.error("[meta-ql] event sent but the 'sent' tag could not be saved", tRes.status);
    return { ok: false, status: 502, code: "sent_but_not_recorded" };
  }
  return { ok: true, status: 200, code: "sent", test };
}
