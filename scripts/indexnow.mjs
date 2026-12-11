#!/usr/bin/env node
/**
 * IndexNow submitter – tells Bing and the other IndexNow search engines which public
 * pages were added, changed or removed. No dependencies (Node 18+). Settings live in
 * indexnow.config.json at the repository root, so the script is the same in every project.
 *
 *   node scripts/indexnow.mjs --since <git-sha>   pages whose date in the last-modified
 *                                                 file differs from that commit (normal use,
 *                                                 run by .github/workflows/indexnow.yml)
 *   node scripts/indexnow.mjs --all               every URL in the live sitemap (first setup
 *                                                 or after a key change only)
 *   add --dry-run to print what would be sent without sending it.
 *
 * Only URLs on the configured host that are in the live sitemap are ever sent, so preview
 * and *.vercel.app addresses, API routes, noindex pages and anything matching "exclude"
 * cannot be submitted. A removed page is sent only once it really answers 404 or 410.
 *
 * The script never fails a deployment: every problem is logged and it still exits 0.
 * Protocol: https://www.indexnow.org/documentation
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const log = (...m) => console.log("[indexnow]", ...m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfg = JSON.parse(readFileSync(new URL("../indexnow.config.json", import.meta.url), "utf8"));
const origin = `https://${cfg.host}`;
const dryRun = flag("--dry-run");

const excluded = (path) => (cfg.exclude ?? []).some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`));
const toUrl = (path) => origin + (path === "/" ? "" : path);
const toPath = (url) => new URL(url).pathname.replace(/\/$/, "") || "/";

async function get(url, init) {
  return fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000), ...init });
}

/** Paths listed in the live sitemap (same host only). */
async function sitemapPaths() {
  const res = await get(cfg.sitemap);
  if (!res.ok) throw new Error(`sitemap answered ${res.status}`);
  const locs = [...(await res.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  return new Set(locs.filter((u) => new URL(u).host === cfg.host).map(toPath));
}

/** The key file must be live and contain exactly the key, or search engines reject the request. */
async function keyFileIsLive() {
  const res = await get(`${origin}/${cfg.key}.txt`);
  return res.ok && (await res.text()).trim() === cfg.key;
}

function datesAt(sha) {
  try {
    return JSON.parse(execFileSync("git", ["show", `${sha}:${cfg.lastModifiedFile}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    return null; // the file did not exist at that commit
  }
}

async function submit(urls) {
  const body = JSON.stringify({ host: cfg.host, key: cfg.key, keyLocation: `${origin}/${cfg.key}.txt`, urlList: urls });
  const waits = [0, 30000, 90000]; // first try, then two retries for rate limits and server errors
  for (let i = 0; i < waits.length; i++) {
    if (waits[i]) { log(`waiting ${waits[i] / 1000}s before retry ${i}`); await sleep(waits[i]); }
    let res;
    try {
      res = await get(cfg.endpoint, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body });
    } catch (e) {
      log(`network error: ${e.message}`);
      continue;
    }
    const text = (await res.text().catch(() => "")).slice(0, 300);
    log(`response ${res.status} ${res.statusText} ${text}`.trim());
    if (res.status === 200) return log(`accepted: ${urls.length} URL(s) submitted`), true;
    if (res.status === 202) return log(`accepted: ${urls.length} URL(s) received, key validation pending`), true;
    if (res.status === 429 || res.status >= 500) continue; // rate limited or server trouble: retry
    // 400 bad format, 403 key not valid, 422 URLs do not match host/key: retrying cannot help.
    return log("not accepted; not retrying"), false;
  }
  return log("gave up after retries"), false;
}

async function main() {
  if (/\.vercel\.app$/.test(cfg.host)) return log("configured host is a Vercel address; nothing sent");
  const live = await sitemapPaths();
  let paths = [];

  if (flag("--all")) {
    paths = [...live];
  } else if (value("--since")) {
    const before = datesAt(value("--since"));
    const now = JSON.parse(readFileSync(new URL(`../${cfg.lastModifiedFile}`, import.meta.url), "utf8"));
    if (!before) return log(`no ${cfg.lastModifiedFile} at ${value("--since")}; nothing to compare, nothing sent`);
    const changed = Object.keys(now).filter((p) => now[p] !== before[p] && live.has(p));
    const gone = [];
    for (const p of Object.keys(before).filter((p) => !(p in now) && !live.has(p))) {
      const status = (await get(toUrl(p), { method: "HEAD" }).catch(() => ({ status: 0 }))).status;
      if (status === 404 || status === 410) gone.push(p);
      else log(`${p} left the list but answers ${status}; not reported as removed`);
    }
    log(`changed or new: ${changed.length}, removed: ${gone.length}`);
    paths = [...changed, ...gone];
  } else {
    return log("usage: indexnow.mjs --since <sha> | --all  [--dry-run]");
  }

  const urls = [...new Set(paths.filter((p) => !excluded(p)).map(toUrl))].slice(0, 10000);
  if (urls.length === 0) return log("nothing to submit");
  urls.forEach((u) => log("  ", u));
  if (dryRun) return log(`dry run: ${urls.length} URL(s) would be submitted`);
  if (!(await keyFileIsLive())) return log(`key file ${origin}/${cfg.key}.txt is not live yet; nothing sent`);
  await submit(urls);
}

main().catch((e) => log(`failed without sending: ${e.message}`)).finally(() => process.exit(0));
