#!/usr/bin/env node
// Production monitor for cuisinefoods.co.za. Read-only: it changes nothing on the website or in GHL.
//
//   node scripts/monitor.mjs --checks site     website, SSL certificate, form API health
//   node scripts/monitor.mjs --checks crm      GHL: website enquiries, duplicates, allocation queue
//   node scripts/monitor.mjs --checks all [--dry-run]
//
// Two kinds of finding, kept apart on purpose:
//   TECHNICAL FAILURE    something is broken – alert sent, exit code 1 (the run shows as failed)
//   ALLOCATION REMINDER  an enquiry has waited longer than the agreed working-day threshold for the
//                        allocator. Manual allocation is normal; this is a reminder, not a failure.
// Low lead volume is never checked. Output and alerts carry counts and GHL record IDs only –
// never names, emails or phone numbers.
//
// Environment: MONITOR_GHL_TOKEN (read-only GHL token; CRM checks are skipped without it),
//              ALERT_WEBHOOK_URL (optional; where alerts are POSTed). See docs/RELIABILITY.md.
import { readFileSync } from "node:fs";
import tls from "node:tls";

const cfg = JSON.parse(readFileSync(new URL("../monitor.config.json", import.meta.url), "utf8"));
const args = process.argv.slice(2);
const checks = args.includes("--checks") ? args[args.indexOf("--checks") + 1] : "all";
const dryRun = args.includes("--dry-run");
const API = "https://services.leadconnectorhq.com";
const technical = []; // { title, detail?, ids? }
const reminders = [];
const notes = [];
const MIN = 60 * 1000;

const get = (url, init = {}) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000), ...init });

// ---------- website ----------
async function siteChecks() {
  const host = new URL(cfg.site).host;
  for (const path of cfg.pages) {
    try {
      const res = await get(cfg.site + path);
      const body = await res.text();
      if (res.status !== 200) technical.push({ title: `Page ${path} answered HTTP ${res.status}` });
      else if (!/Cuisine Foods|<urlset/i.test(body)) technical.push({ title: `Page ${path} loaded but its content looks wrong` });
    } catch (e) {
      technical.push({ title: `Page ${path} could not be reached (${e.name})` });
    }
  }
  try {
    const res = await get(`http://${host}/`);
    if (![301, 308].includes(res.status) || !(res.headers.get("location") ?? "").startsWith("https://")) technical.push({ title: `http:// no longer redirects to https:// (HTTP ${res.status})` });
  } catch (e) {
    technical.push({ title: `http://${host} could not be reached (${e.name})` });
  }
  // SSL certificate – read directly; skipped where this machine can only reach the site through a proxy.
  if (process.env.HTTPS_PROXY || process.env.https_proxy) notes.push("SSL expiry not checked here (behind a proxy).");
  else {
    try {
      const days = await new Promise((resolve, reject) => {
        const socket = tls.connect({ host, port: 443, servername: host, timeout: 15000 }, () => {
          const cert = socket.getPeerCertificate();
          const ok = socket.authorized;
          socket.end();
          if (!ok) reject(new Error("certificate not trusted"));
          else resolve(Math.floor((Date.parse(cert.valid_to) - Date.now()) / (24 * 60 * MIN)));
        });
        socket.on("error", reject);
        socket.on("timeout", () => socket.destroy(new Error("timeout")));
      });
      if (days < cfg.sslMinDays) technical.push({ title: `SSL certificate expires in ${days} days (it should renew itself; minimum ${cfg.sslMinDays})` });
      else notes.push(`SSL certificate valid for ${days} more days.`);
    } catch (e) {
      technical.push({ title: `SSL certificate check failed (${e.message})` });
    }
  }
  // Form API health: the site's own self-checks. They create nothing.
  try {
    const res = await get(`${cfg.site}/api/quote`);
    const data = await res.json().catch(() => ({}));
    if (res.status !== 200) technical.push({ title: `Quote form API health answered HTTP ${res.status}` });
    else if (data.configured !== true) technical.push({ title: "Quote form API: the GHL token is not configured on the website" });
    else if (data.ghl !== "ok") technical.push({ title: `Quote form API: GHL does not accept the website's token (${data.ghl})` });
  } catch (e) {
    technical.push({ title: `Quote form API health could not be reached (${e.name})` });
  }
  try {
    const res = await get(`${cfg.site}/api/whatsapp-lead`);
    if (res.status === 405) notes.push("WhatsApp API self-check is not deployed yet (HTTP 405).");
    else {
      const data = await res.json().catch(() => ({}));
      if (res.status !== 200 || data.configured !== true) technical.push({ title: "WhatsApp popup API: the GHL webhook is not configured on the website" });
    }
  } catch (e) {
    technical.push({ title: `WhatsApp popup API could not be reached (${e.name})` });
  }
}

// ---------- GHL ----------
async function ghl(method, path, body) {
  const res = await get(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.MONITOR_GHL_TOKEN}`, Version: "2021-07-28", Accept: "application/json", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`GHL ${path.split("?")[0]} answered HTTP ${res.status}`);
  return res.json();
}

/** Working hours (Mon–Fri, local office hours) between two instants. Public holidays are not known here. */
export function workingHoursBetween(startMs, endMs, a = cfg.allocation) {
  const offset = a.utcOffsetHours * 60 * MIN;
  let total = 0;
  const day = new Date(startMs + offset);
  day.setUTCHours(0, 0, 0, 0);
  for (let d = day.getTime(); d < endMs + offset; d += 24 * 60 * MIN) {
    const weekday = new Date(d).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const open = d + a.workdayStartHour * 60 * MIN;
    const shut = d + a.workdayEndHour * 60 * MIN;
    total += Math.max(0, Math.min(shut, endMs + offset) - Math.max(open, startMs + offset));
  }
  return total / (60 * MIN);
}

async function crmChecks() {
  if (!process.env.MONITOR_GHL_TOKEN) {
    notes.push("CRM checks skipped: MONITOR_GHL_TOKEN is not set.");
    return;
  }
  const L = cfg.ghlLocationId;
  const now = Date.now();
  const since = Math.max(now - cfg.lookbackDays * 24 * 60 * MIN, Date.parse(cfg.ignoreEnquiriesBefore));
  const ids = (list) => list.map((x) => x.id);

  // 1) Website enquiries that created a contact: each needs an opportunity and its attribution.
  const contacts = [];
  for (const page of [1, 2]) {
    const data = await ghl("POST", "/contacts/search", { locationId: L, pageLimit: 100, page, sort: [{ field: "dateAdded", direction: "desc" }] });
    contacts.push(...(data.contacts ?? []));
    if ((data.contacts ?? []).length < 100 || Date.parse(data.contacts.at(-1).dateAdded) < since) break;
  }
  const website = contacts.filter((c) => Date.parse(c.dateAdded) >= since && ((c.tags ?? []).includes(cfg.websiteFormTag) || (c.source ?? "").startsWith(cfg.websiteSourcePrefix)));
  const noOpportunity = website.filter((c) => now - Date.parse(c.dateAdded) > cfg.opportunityGraceMinutes * MIN && (c.opportunities ?? []).length === 0);
  const noAttribution = website.filter((c) => !(c.customFields ?? []).some((f) => f.id === cfg.attributionFieldId && String(f.value ?? "").trim()));
  if (noOpportunity.length) technical.push({ title: `${noOpportunity.length} website enquiry(ies) have no opportunity – the lead workflow did not run`, ids: ids(noOpportunity) });
  if (noAttribution.length) technical.push({ title: `${noAttribution.length} website enquiry(ies) were saved without attribution`, ids: ids(noAttribution) });
  notes.push(`${website.length} new website contact(s) since ${new Date(since).toISOString().slice(0, 10)} checked.`);

  // 2) Repeat-enquiry alerts that were never picked up (the GHL workflow removes the tag when it has run).
  const stuck = await ghl("POST", "/contacts/search", { locationId: L, pageLimit: 50, filters: [{ field: "tags", operator: "contains", value: cfg.repeatEnquiryTag }] });
  const stuckOld = (stuck.contacts ?? []).filter((c) => now - Date.parse(c.dateUpdated) > cfg.repeatTagGraceMinutes * MIN);
  if (stuckOld.length) technical.push({ title: `${stuckOld.length} returning-customer enquiry(ies) still carry the "${cfg.repeatEnquiryTag}" tag – the alert workflow has not run`, ids: ids(stuckOld) });

  // 3) Unexpected duplicates: the same contact given two opportunities in the same pipeline within minutes.
  const recent = await ghl("GET", `/opportunities/search?location_id=${L}&limit=100&order=added_desc`);
  const opps = (recent.opportunities ?? []).filter((o) => Date.parse(o.createdAt) >= since).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const dupes = new Set();
  const last = new Map();
  for (const o of opps) {
    const key = `${o.contactId}:${o.pipelineId}`;
    const t = Date.parse(o.createdAt);
    if (last.has(key) && t - last.get(key) < cfg.duplicateWindowMinutes * MIN) dupes.add(o.contactId);
    last.set(key, t);
  }
  if (dupes.size) technical.push({ title: `${dupes.size} contact(s) received duplicate opportunities within ${cfg.duplicateWindowMinutes} minutes`, ids: [...dupes] });

  // 4) Manual allocation queue – a reminder only, counted in working hours.
  const pipelines = (await ghl("GET", `/opportunities/pipelines?locationId=${L}`)).pipelines ?? [];
  const waiting = [];
  for (const p of pipelines.filter((x) => x.name.startsWith(cfg.allocation.pipelineNamePrefix))) {
    const stage = Object.fromEntries(p.stages.map((s) => [s.id, s.name]));
    const data = await ghl("GET", `/opportunities/search?location_id=${L}&pipeline_id=${p.id}&status=open&limit=100`);
    for (const o of data.opportunities ?? []) {
      const hours = workingHoursBetween(Date.parse(o.createdAt), now);
      if (hours > cfg.allocation.thresholdWorkingHours) waiting.push({ id: o.id, where: `${p.name} / ${stage[o.pipelineStageId] ?? "?"}`, hours: Math.round(hours) });
    }
  }
  if (waiting.length) reminders.push({ title: `${waiting.length} enquiry(ies) have waited more than ${cfg.allocation.thresholdWorkingHours} working hours for allocation`, detail: waiting.map((w) => `${w.where}: ${w.hours} working hours (opportunity ${w.id})`).join("\n") });
}

// ---------- report ----------
async function sendAlert(type, items) {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url || dryRun || items.length === 0) return;
  const body = {
    type,
    source: "monitor",
    summary: items.map((i) => i.title).join(" | ").slice(0, 900),
    details: items.map((i) => [i.title, i.detail, i.ids?.length ? `GHL contact IDs: ${i.ids.join(", ")}` : ""].filter(Boolean).join("\n")).join("\n\n").slice(0, 4000),
    time: new Date().toISOString(),
  };
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    console.log(`alert (${type}) delivered: HTTP ${res.status}`);
  } catch (e) {
    console.log(`alert (${type}) could NOT be delivered (${e.name})`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [name, run] of [["site", siteChecks], ["crm", crmChecks]]) {
    if (checks !== "all" && checks !== name) continue;
    try {
      await run();
    } catch (e) {
      technical.push({ title: `${name} checks could not finish: ${e.message}` });
    }
  }
  // The run log can be public: titles and counts only. Record IDs go in the alert, not the log.
  for (const n of notes) console.log(`note: ${n}`);
  for (const r of reminders) console.log(`ALLOCATION REMINDER: ${r.title}`);
  for (const t of technical) console.log(`TECHNICAL FAILURE: ${t.title}`);
  if (!technical.length && !reminders.length) console.log("All checks passed.");
  await sendAlert("website_technical_alert", technical);
  await sendAlert("allocation_reminder", reminders);
  process.exit(technical.length ? 1 : 0);
}
