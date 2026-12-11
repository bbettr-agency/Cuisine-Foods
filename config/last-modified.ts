/**
 * LAST-MODIFIED DATES for the XML sitemap – one verified date per URL.
 *
 * Each date is the day the page's visible main content last changed ON THE LIVE SITE.
 * They were established on 2026-12-11 by building every past production deployment of
 * `main` and comparing each page's main text against the current one; a page keeps the
 * date of the earliest deployment from which its text is identical to today's.
 * (/request-a-quote is rendered on demand, so its date comes from the deployment that
 * replaced its form.)
 *
 * RULE: change a date here only when that page's content really changes, in the same
 * commit as the change. Do not bulk-refresh. A page missing from this list gets no
 * <lastmod> at all, which is better than a guessed one.
 */
const D_2026_12_03 = "2026-12-03"; // launch deployment: three branches, new addresses, custom form, new articles
const D_2026_10_12 = "2026-10-12";
const D_2026_10_06 = "2026-10-06";
const D_2026_09_22 = "2026-09-22";

export const lastModified: Record<string, string> = {
  "/": D_2026_12_03,
  "/bulk-cooking-oil-supply": D_2026_12_03,
  "/used-cooking-oil-collection": D_2026_12_03,
  "/used-cooking-oil-collection/get-paid": D_2026_12_03,
  "/used-cooking-oil-collection/compliance": D_2026_12_03,
  "/locations": D_2026_12_03,
  "/about": D_2026_12_03,
  "/contact": D_2026_12_03,
  "/request-a-quote": D_2026_12_03,
  "/privacy-policy": D_2026_12_03,
  "/sunflower-oil": D_2026_12_03,
  "/palm-olein": D_2026_12_03,
  "/soya-oil": D_2026_12_03,
  "/frying-oil": D_2026_12_03,
  "/cooking-oil-recycling": D_2026_12_03,
  "/kwazulu-natal": D_2026_12_03,
  "/gauteng": D_2026_12_03,
  "/gauteng/johannesburg": D_2026_12_03,
  "/gauteng/pretoria": D_2026_12_03,
  "/western-cape": D_2026_12_03,
  "/western-cape/cape-town": D_2026_12_03,
  "/western-cape/northern-suburbs": D_2026_12_03,
  "/resources": D_2026_12_03,
  "/resources/frying": D_2026_12_03,
  "/resources/best-oil-for-commercial-deep-frying": D_2026_12_03,
  "/resources/commercial-frying-guide": D_2026_12_03,
  "/resources/when-to-change-fryer-oil": D_2026_12_03,
  "/resources/reduce-commercial-cooking-oil-costs": D_2026_12_03,

  "/grease-trap-cleaning": D_2026_10_12,
  "/uco-compliance-reporting": D_2026_10_12,

  "/cooking-oil-for-restaurants": D_2026_10_06,
  "/cooking-oil-for-hotels": D_2026_10_06,
  "/cooking-oil-for-caterers": D_2026_10_06,
  "/cooking-oil-for-food-manufacturers": D_2026_10_06,
  "/cooking-oil-for-franchises": D_2026_10_06,
  "/resources/how-to-dispose-of-used-cooking-oil": D_2026_10_06,
  "/resources/is-it-legal-to-reuse-cooking-oil-in-restaurants": D_2026_10_06,
  "/resources/used-cooking-oil-price-per-litre": D_2026_10_06,
  "/resources/how-used-cooking-oil-becomes-biodiesel": D_2026_10_06,
  "/resources/used-cooking-oil-regulations-south-africa": D_2026_10_06,

  "/resources/used-cooking-oil": D_2026_09_22,
};
