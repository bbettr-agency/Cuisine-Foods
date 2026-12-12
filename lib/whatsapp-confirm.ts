import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A short-lived proof that /api/whatsapp-lead accepted one specific submission (server only).
 * /api/whatsapp-lead/confirm asks for it back, so that route can only be used to check an
 * enquiry this site really forwarded – never to look up arbitrary people in GHL.
 */
const MAX_AGE_MS = 10 * 60 * 1000;

const sign = (secret: string, submissionId: string, email: string, phone: string, ts: number) =>
  createHmac("sha256", secret).update(`${submissionId}|${email}|${phone}|${ts}`).digest("hex");

export function confirmToken(secret: string, submissionId: string, email: string, phone: string, ts: number): string {
  return `${ts}.${sign(secret, submissionId, email, phone, ts)}`;
}

/** Returns the time the submission was accepted, or null if the token is wrong or too old. */
export function readConfirmToken(secret: string, token: string, submissionId: string, email: string, phone: string): number | null {
  const [tsText, mac] = token.split(".");
  const ts = Number(tsText);
  if (!Number.isFinite(ts) || !mac || Date.now() - ts > MAX_AGE_MS || ts > Date.now() + 60000) return null;
  const expected = Buffer.from(sign(secret, submissionId, email, phone, ts));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given) ? ts : null;
}
