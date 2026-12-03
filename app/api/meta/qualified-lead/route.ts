import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendQualifiedLead } from "@/lib/meta-qualified-lead";

/**
 * POST /api/meta/qualified-lead — called by the GHL "Facebook Api" workflow when
 * Bbettr adds the `qualified lead` tag. Body: { "contactId": "<GHL contact id>" }.
 *
 *  - Authenticated: the request must carry the shared secret in
 *    "Authorization: Bearer …" (META_QL_WEBHOOK_SECRET). Anything else is refused.
 *  - It trusts only the contact id; everything else is read from GHL server-side.
 *  - Sends ONE "QualifiedLead" event per customer. Never the website Lead event.
 *  - Inert until configured: without the variables below it answers 503.
 *  - Logs step names and status codes only – never customer details or tokens.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inFlight = new Set<string>(); // same contact arriving twice at once (webhook retry)
const json = (status: number, body: object) => NextResponse.json(body, { status });

function authorised(request: Request, secret: string): boolean {
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.META_QL_WEBHOOK_SECRET;
  const ghlToken = process.env.GHL_API_TOKEN;
  const metaToken = process.env.META_CAPI_ACCESS_TOKEN;
  if (!secret || secret.length < 24 || !ghlToken || !metaToken) return json(503, { ok: false, code: "not_configured" });
  if (!authorised(request, secret)) return json(401, { ok: false, code: "unauthorised" });

  let contactId = "";
  try {
    const body = (await request.json()) as { contactId?: unknown };
    contactId = typeof body.contactId === "string" ? body.contactId.trim() : "";
  } catch {
    return json(400, { ok: false, code: "invalid" });
  }
  if (!/^[A-Za-z0-9]{10,40}$/.test(contactId)) return json(400, { ok: false, code: "invalid" });

  if (inFlight.has(contactId)) return json(409, { ok: false, code: "in_progress" });
  inFlight.add(contactId);
  try {
    const result = await sendQualifiedLead(contactId, {
      ghlToken,
      metaToken,
      testEventCode: process.env.META_TEST_EVENT_CODE || undefined,
      live: process.env.META_QL_LIVE === "true",
      actionSource: process.env.META_QL_ACTION_SOURCE || "system_generated",
      ghlBase: process.env.GHL_API_BASE_URL || "https://services.leadconnectorhq.com",
      metaBase: process.env.META_GRAPH_BASE_URL || "https://graph.facebook.com",
      graphVersion: process.env.META_GRAPH_VERSION || "v25.0",
    });
    return json(result.status, result.ok ? { ok: true, code: result.code, test: result.test, meta: result.meta } : { ok: false, code: result.code, meta: result.meta });
  } catch {
    console.error("[meta-ql] request failed or timed out");
    return json(502, { ok: false, code: "upstream" });
  } finally {
    inFlight.delete(contactId);
  }
}
