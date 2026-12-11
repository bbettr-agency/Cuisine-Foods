import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { products } from "@/config/products";
import { ucoServices } from "@/config/services";
import { buyers } from "@/config/buyers";
import { provinces, metros } from "@/config/locations";
import { articles, clusters } from "@/config/resources";
import { hrefFor } from "@/lib/registry";
import { privacyPolicy } from "@/config/privacy";
import { getHub } from "@/config/coverage";
import { lastModified } from "@/config/last-modified";

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const base = site.url.replace(/\/$/, "");
  const url = (p: string) => `${base}${p === "/" ? "" : p}`;
  // Verified per-page dates (config/last-modified.ts). A page without one gets no <lastmod>.
  const add = (p: string, priority: number) =>
    entries.push({ url: url(p), lastModified: lastModified[p], changeFrequency: "monthly", priority });

  const staticPaths: [string, number][] = [
    ["/", 1.0],
    ["/bulk-cooking-oil-supply", 0.9],
    ["/used-cooking-oil-collection", 0.9],
    ["/locations", 0.6],
    ["/about", 0.6],
    ["/contact", 0.6],
    ["/request-a-quote", 0.7],
    ["/resources", 0.5],
  ];

  // The privacy policy joins the sitemap once it has been confirmed and reviewed.
  if (privacyPolicy.reviewed) staticPaths.push([privacyPolicy.path, 0.3]);

  for (const [p, priority] of staticPaths) {
    add(p, priority);
  }
  for (const p of [...products, ...ucoServices, ...buyers]) {
    add(hrefFor(p), 0.8);
  }
  // KwaZulu-Natal has its own page (not in the editorial `provinces` list); listed once the branch is open.
  if (getHub("kwazulu-natal")?.status === "open") {
    add("/kwazulu-natal", 0.8);
  }
  for (const pr of provinces) {
    add(`/${pr.slug}`, 0.8);
  }
  for (const m of metros) {
    add(`/${m.provinceSlug}/${m.slug}`, 0.7);
  }
  for (const c of Object.values(clusters)) {
    add(`/resources/${c.slug}`, 0.5);
  }
  for (const a of articles) {
    add(`/resources/${a.slug}`, 0.5);
  }

  return entries;
}
