import Link from "next/link";
import { Check, MapPin } from "lucide-react";
import { Container, Section } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { CtaBand } from "@/components/funnel/cta-band";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbSchema } from "@/lib/schema";
import { getHub } from "@/config/coverage";
import { site } from "@/config/site";
import { quoteHref, telUrl } from "@/config/conversion";

/**
 * KwaZuluNatalView — the KwaZulu-Natal province page. The branch is open and
 * operating (client-confirmed). The page states only what is confirmed: the office
 * address, the same hours as the other branches, and the two confirmed services
 * (bulk supply and used-oil collection). No local phone number, metro list or
 * collection schedule is published, and no LocalBusiness schema is emitted until
 * the exact map pin is verified (see config/coverage.ts).
 */
export function KwaZuluNatalView() {
  const hub = getHub("kwazulu-natal");
  const crumbs = [{ name: "Home", path: "/" }, { name: "KwaZulu-Natal", path: "/kwazulu-natal" }];

  const confirmed = [
    hub?.services.supply ? "Bulk commercial cooking oil supply" : null,
    hub?.services.ucoCollection ? "Used cooking oil collection" : null,
  ].filter(Boolean) as string[];

  return (
    <>
      <JsonLd data={[breadcrumbSchema(crumbs)]} />

      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10"
          style={{ background: "radial-gradient(55% 60% at 85% 0%, rgb(var(--gold-100) / 0.6) 0%, transparent 60%)" }}
        />
        <Container className="py-12 lg:py-16">
          <Breadcrumbs items={crumbs} />
          <Reveal>
            <p className="eyebrow mb-3 inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 text-gold-600" /> KwaZulu-Natal · Regional branch
            </p>
            <h1 className="max-w-3xl text-display text-ink">Bulk cooking oil and used-oil collection in KwaZulu-Natal</h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-soft">
              Our KwaZulu-Natal branch in Queensburgh supplies commercial cooking oil and collects used cooking oil for
              kitchens across the province – the same service our Gauteng and Western Cape branches provide.
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button href={quoteHref("supply")} size="lg">Get a Bulk Oil Quote</Button>
              <Button href={quoteHref("uco")} variant="outline" size="lg">Arrange Used-Oil Collection</Button>
            </div>
          </Reveal>
        </Container>
      </section>

      <Section>
        <div className="mx-auto max-w-3xl">
          <SectionHeading eyebrow="What we do here" title="Our services in KwaZulu-Natal" />
          <p className="mt-6 text-lg leading-relaxed text-ink-soft">
            KwaZulu-Natal is a regional branch in our national network, alongside Gauteng and the Western Cape. From
            here we offer:
          </p>
          <ul className="mt-6 space-y-3">
            {confirmed.map((s) => (
              <li key={s} className="flex items-start gap-3 text-ink">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> <span className="text-lg">{s}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 rounded-[var(--radius)] border border-gold-500/30 bg-gold-100/40 p-5 text-sm leading-relaxed text-ink-soft">
            {hub?.address ? (
              <>
                <span className="font-semibold text-ink">Our KwaZulu-Natal office:</span> {hub.address.lines.join(", ")}.{" "}
                {hub.map ? (
                  <a href={hub.map.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 hover:underline">Open in Google Maps</a>
                ) : null}
                <br />
              </>
            ) : null}
            <span className="font-semibold text-ink">Hours:</span> {site.contact.hours}. Call{" "}
            <a href={telUrl} className="font-semibold text-brand-700 hover:underline">{site.contact.phone.display}</a> or send
            an enquiry and our team will confirm delivery and collection for your area.
          </p>
        </div>
      </Section>

      <Section alt className="border-t border-line">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-lg leading-relaxed text-ink-soft">
Kitchens in other provinces? Explore our{" "}
            <Link href="/gauteng" className="font-semibold text-brand-700 hover:underline">Gauteng</Link> and{" "}
            <Link href="/western-cape" className="font-semibold text-brand-700 hover:underline">Western Cape</Link>{" "}
            coverage, or see the whole{" "}
            <Link href="/locations" className="font-semibold text-brand-700 hover:underline">national network</Link>.
          </p>
        </div>
      </Section>

      <CtaBand
        title="Supply and collection in KwaZulu-Natal"
        body="Tell us what your kitchen needs and our team will come back to you with a quote or a collection arrangement."
        primaryLabel="Get a Bulk Oil Quote"
        primaryHref={quoteHref("supply")}
      />
    </>
  );
}
