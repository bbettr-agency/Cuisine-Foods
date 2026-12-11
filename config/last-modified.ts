import dates from "./last-modified.json";

/**
 * LAST-MODIFIED DATES for the XML sitemap – one verified date per URL, stored in
 * config/last-modified.json (plain JSON so scripts/indexnow.mjs can read it too).
 *
 * Each date is the day the page's visible main content last changed ON THE LIVE SITE.
 * They were established on 2026-12-11 by building every past production deployment of
 * `main` and comparing each page's main text against the current one; a page keeps the
 * date of the earliest deployment from which its text is identical to today's.
 * (/request-a-quote is rendered on demand, so its date comes from the deployment that
 * replaced its form.)
 *
 * RULE: change a date in the JSON only when that page's content really changes, in the
 * same commit as the change. Do not bulk-refresh. A page missing from the list gets no
 * <lastmod> at all, which is better than a guessed one. Changing a date is also what
 * tells IndexNow (Bing and others) to re-crawl the page after the next deployment.
 */
export const lastModified: Record<string, string> = dates;
