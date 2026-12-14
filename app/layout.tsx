import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

import { site } from "@/config/site";
import { seo } from "@/config/seo";
import { siteGraph } from "@/lib/schema";
import { JsonLd } from "@/components/seo/json-ld";
import { Header } from "@/components/funnel/header";
import { Footer } from "@/components/funnel/footer";
import { FloatingWhatsApp } from "@/components/funnel/floating-whatsapp";
import { StickyMobileCTA } from "@/components/funnel/sticky-mobile-cta";
import { ChromeGate } from "@/components/funnel/chrome-gate";
import { AttributionCapture } from "@/components/funnel/funnel-link";
import { WhatsAppLeadPopup } from "@/components/funnel/whatsapp-lead-popup";
import { Analytics } from "@/components/shared/analytics";
import { MetaPixel } from "@/components/funnel/meta-pixel";

// Inter and Plus Jakarta Sans, self-hosted from app/fonts (the same Latin variable files
// Google Fonts serves). Loading them with next/font/google made every uncached build depend
// on a live Google Fonts response, and Next 14.2 fails the whole build when that response
// comes back in a form it cannot parse ("Cannot read properties of null (reading '1')").
const inter = localFont({
  src: "./fonts/inter-latin-variable.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
});
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-latin-variable.woff2",
  weight: "600 800",
  style: "normal",
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: seo.defaultTitle, template: "%s" },
  description: seo.defaultDescription,
  keywords: seo.keywords,
  applicationName: site.name,
  authors: [{ name: "Bbettr Agency", url: "https://www.bbettragency.com" }],
  alternates: { canonical: site.url },
  icons: { icon: site.brand.favicon, shortcut: site.brand.favicon, apple: site.brand.logoIcon },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: site.locale,
    url: site.url,
    title: seo.defaultTitle,
    description: seo.defaultDescription,
    images: [{ url: seo.ogImage, width: 1200, height: 630, alt: seo.ogImageAlt }],
  },
  twitter: { card: seo.twitterCard, title: seo.defaultTitle, description: seo.defaultDescription, images: [seo.ogImage] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#FAF6EE", // warm cream – matches the header / page background
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-ZA" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="min-h-dvh">
        <JsonLd data={siteGraph()} />
        {/* Remembers ad parameters from whichever page a visitor lands on, so they reach the form. */}
        <AttributionCapture />
        {/* One popup for every WhatsApp link on the site (all pages, including the funnels). */}
        <WhatsAppLeadPopup />
        <Analytics />
        {/* The one Meta Pixel for the whole site: initialised once, one PageView per page. */}
        <MetaPixel />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-paper">
          Skip to content
        </a>
        <ChromeGate
          header={<Header />}
          footer={<Footer />}
          floating={<FloatingWhatsApp />}
          sticky={<StickyMobileCTA />}
        >
          {children}
        </ChromeGate>
      </body>
    </html>
  );
}
