# Production reliability (updated 12 Dec 2026)

Decisions in force:

- Manual rep allocation, allocation reminders, stale-lead notices and returning-customer
  handling are Cuisine Foods' own operational processes. **Nothing here monitors or changes them.**
- Returning-customer behaviour on the quote form is **unchanged** (the visitor is offered the
  standard GHL form). The repeat-enquiry code path exists but is **off and not approved**
  (`GHL_REPEAT_ENQUIRY_ENABLED` is not set; no GHL workflow is to be created for it).
- Meta QualifiedLead stays off.

| Item | What switches it on | State |
|---|---|---|
| WhatsApp attribution values in the webhook | Deployed; GHL ignores them until mapped (§1) | Waiting for the GHL mapping |
| Failure alerts from the website | Vercel variable `ALERT_WEBHOOK_URL` | Off until set |
| Scheduled monitor | Runs from `main`; needs two GitHub secrets | Site checks run; CRM checks and alerts wait for the secrets |
| Meta Lead event for WhatsApp | `WHATSAPP_META_EVENT = "Lead"` in `config/whatsapp-popup.ts` | "Contact" (unchanged) until verified |
| GA4 | `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Not built into production yet |

---

## 1. WhatsApp attribution

### What the website now sends
`POST /api/whatsapp-lead` forwards two extra values to the existing GHL inbound webhook:

| Webhook key | Content |
|---|---|
| `website_attribution` | The same text the quote form writes to the "Website attribution" contact field: one `key: value` per line (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `fbclid`, `gclid`, `fbc`, `fbp`, `landing_page`). |
| `enquiry_note` | The whole enquiry as ready-made text: heading, date and time (SAST), contact details given, province, page, WhatsApp button message and this enquiry's attribution. |

All earlier keys are unchanged (`first_name`, `last_name`, `email`, `phone`, `province`, `source`,
`page`, `whatsapp_cta_message`, `whatsapp_number`, `marketing_opt_in`, the individual `utm_*` keys,
`submitted_at`).

### GHL changes needed – workflow "Whatsapp Workflows" (not made; needs approval)
The API does not show a workflow's steps, so these are written against the standard layout
(Inbound Webhook trigger → Create/Update Contact → Create Opportunity). A screenshot of the
current steps would let the instructions be made click-exact.

1. **Trigger → Inbound Webhook → "Fetch sample requests".** Pick a request that contains
   `website_attribution` and `enquiry_note`. One only exists after the new code has sent one
   (test scenario 5 provides it).
2. **Create/Update Contact action:** remove the mapping of **Contact Source**. Leave name,
   email, phone and Location (`{{inboundWebhookRequest.province}}`) as they are.
3. **Add If/Else "Source empty?"** – condition: Contact Details → Source → *is empty*.
   - Yes branch: **Update Contact Field** → Contact Source = `{{inboundWebhookRequest.source}}`.
   - No branch: nothing. (An existing contact keeps its original source.)
4. **Add If/Else "Attribution empty?"** – condition: Custom field "Website attribution" → *is empty*.
   - Yes branch: **Update Contact Field** → Website attribution = `{{inboundWebhookRequest.website_attribution}}`.
   - No branch: nothing. (Original acquisition attribution is preserved.)
5. **Add "Add to Notes"** (runs for every enquiry, after both If/Else blocks) →
   note = `{{inboundWebhookRequest.enquiry_note}}`. This keeps the latest enquiry and its
   attribution on the contact without overwriting anything.
6. **Create Opportunity action:** unchanged. Keep Opportunity Source =
   `{{inboundWebhookRequest.source}}` so each card still shows where that enquiry came from.

Result: first-touch attribution and source stay as they were; every later enquiry is a dated
note with its own attribution.

---

## 2. Returning customers – no change

An existing contact who submits the quote form is offered the standard GHL form, exactly as
before. No note, tag, alert or workflow is involved. The prepared repeat-enquiry path stays
disabled; do not set `GHL_REPEAT_ENQUIRY_ENABLED`.

---

## 3. Technical monitoring

Technical failures only. Not covered, on purpose: allocation, rep follow-up, stale leads,
returning customers, lead volume, and anything in the CRM from before the new website
(`ignoreEnquiriesBefore` in `monitor.config.json`).

| Part | Where it runs | Covers |
|---|---|---|
| `scripts/monitor.mjs --checks site` | GitHub Actions, hourly | Seven key pages load; http→https redirect; SSL certificate (alert under 14 days); quote form API health (token present, GHL accepts it); WhatsApp API configured |
| `scripts/monitor.mjs --checks crm` | GitHub Actions, weekdays 08:40 and 13:40 SAST | New website contacts with no opportunity after 30 min; new website contacts saved without attribution; one contact given two opportunities in the same pipeline within 10 min |
| `lib/technical-alert.ts` | The website, when a submission fails on the server | Failed form and WhatsApp submissions: route, failing step, HTTP status |

**Alerts** go to `ALERT_WEBHOOK_URL`, a GHL inbound webhook whose workflow emails
info@bbettragency.com. Each alert says what failed and what to do; it contains counts and GHL
contact IDs, never names, emails or phone numbers. The repository is public, so run logs carry
counts only.

**Rate limits:** the website sends at most one alert per failing step every ten minutes per
server instance. The monitor alerts a failure once, repeats it only every six hours while it
lasts, and sends one "recovered" message when it clears.

### GHL: ONE new workflow, "Website – technical alert"
1. **Trigger:** Inbound Webhook. Copy its URL – this is `ALERT_WEBHOOK_URL`.
2. **Action:** Internal Notification → Email → to custom email `info@bbettragency.com`.
   Subject `Cuisine Foods website: {{inboundWebhookRequest.summary}}`
   Body `{{inboundWebhookRequest.details}}` and `Time: {{inboundWebhookRequest.time}}`.
   (If GHL refuses to send without a contact, add a Create/Update Contact step first with a
   fixed internal contact such as "Website Monitor".)
3. Publish.

If GHL itself is down the alert cannot be delivered; the failed GitHub run is the second channel.

---

## 4. Meta: Lead event for WhatsApp enquiries (approved, OFF until verified)

Today a confirmed popup submission sends `Contact`. With `WHATSAPP_META_EVENT = "Lead"`:

1. The popup submits; the server forwards it to GHL and returns a short-lived signed proof.
2. WhatsApp opens as usual. In the background the page asks `/api/whatsapp-lead/confirm`.
3. That route looks the contact up in GHL (read-only, up to three times over nine seconds)
   and answers `captured: true` only if a contact with that email or phone exists **and was
   created or updated after the submission**.
4. Only then, and only with advertising consent, one `Lead` is sent with the submission ID as
   its event ID and `content_name: "whatsapp"`.

- De-duplicated by submission ID (in the browser and at Meta). A later, separate enquiry has
  its own ID and sends its own Lead.
- Never sent on a click, on opening WhatsApp, or on "Continue to WhatsApp without submitting".
- The quote form's Lead event is unchanged.

Before switching on, the controlled test must confirm that GHL updates the contact's
"updated" time for an enquiry from an existing contact once §1's mapping is in place; if it
does not, those enquiries would not send a Lead.

---

## 5. Google Analytics 4 – plan (nothing built)

**Existing property:** none is referenced on the live site, in the code or in the project
documents. Please check analytics.google.com (Admin → Property → Data streams) and
tagmanager.google.com under the Google login that verified Search Console. If a GA4 property
for cuisinefoods.co.za exists, reuse it.

**Needed from you:** the Measurement ID (`G-XXXXXXXXXX`) of the existing or new web data
stream. No account access is needed for the build. To confirm reports afterwards, Viewer
access for one Bbettr login is enough.

**Build (small):** gtag.js loaded directly (no Tag Manager), ID in `NEXT_PUBLIC_GA_MEASUREMENT_ID`.

| Requirement | How |
|---|---|
| Traffic, acquisition, organic, paid | Standard GA4 reports from page views plus the UTMs already on ad links. Link Search Console in GA4 Admin. Link Google Ads only if it is used. |
| Funnel entry | Event `funnel_start` on `/quote`, `/quote/buy`, `/quote/collect` (parameter `service`). |
| Funnel progression | Event `form_step` with `step` 1, 2, 3 and `service`. |
| Successful form submission | Event `generate_lead` with `method: form`, sent at the same point as the Meta Lead (after the server confirmed). |
| Successful WhatsApp capture | Event `generate_lead` with `method: whatsapp`, after the server confirmed. |
| Conversion rates | Mark `generate_lead` as a key event; one saved funnel exploration: session → funnel_start → form_step 2 → form_step 3 → generate_lead. |

No personal information is sent to GA4.

**Consent (approved):** separate analytics consent. Google Consent Mode v2 with everything denied by default. `analytics_storage` is
granted only by an analytics choice; `ad_storage`, `ad_user_data` and `ad_personalization`
follow the existing advertising choice (`cf_ad_consent`), kept separate. This needs one extra
line or option in the existing consent banner, and the banner would have to appear on all
pages rather than only enquiry pages.

---

## 6. Controlled production test plan (not executed)

### Before
- Agree a date and a weekday-morning slot. Tell the allocator and every rep, in writing, that
  contacts named **TEST** will appear and must not be phoned.
- Test identities: first name `TEST`, business name `TEST DO NOT CALL 1` … `8`, agency-owned
  email addresses and phone numbers that have never been in GHL.
- Meta: campaigns stay off. **Decline the consent banner in every scenario**, so no event
  reaches Meta at all. Pixel behaviour (one PageView, one Lead with event ID, nothing before
  consent, no personal data) is already proven on production by intercepted tests.
  Meta's Test Events tool only displays events; browser events sent while it is open are
  still recorded in the dataset, so it does not make a live event harmless. No live test
  conversion event is to be sent.
- QualifiedLead stays off and is not tested.

### Scenarios
| # | Route | Province | Checks |
|---|---|---|---|
| 1 | `/quote/buy` | Gauteng | New contact, fields, attribution, tag, ⭐ card |
| 2 | `/quote/collect` | Western Cape | Used-oil field, Cape Town ⭐ pipeline |
| 3 | `/contact` form | KwaZulu-Natal | New-province route |
| 4 | `/request-a-quote` form | Eastern Cape | New-province route |
| 5 | WhatsApp popup | Northern Cape | New contact via popup, new-province route; provides the webhook sample for §1 |
| 6 | WhatsApp popup | Western Cape | Where a WC popup enquiry lands |
| 7 | Scenario 1's identity again on `/quote/buy` | Gauteng | Unchanged behaviour: failure screen, standard form offered, nothing written |
| 8 | Scenario 1's identity on the WhatsApp popup | Gauteng | Source and attribution not overwritten, note added, new ⭐ card |

### What is recorded for each
| Outcome | Who checks | How |
|---|---|---|
| Contact created or untouched, fields, source, attribution, notes | Claude | GHL API, read-only |
| Opportunity: pipeline, stage, source, time created | Claude | GHL API, read-only |
| Workflow ran, which branch | You | Workflow → Execution logs / Enrollment history |
| Allocation | Allocator moves each card as usual | Claude reads time and target pipeline |
| Rep notification received | Each rep confirms by reply | – |
| Agency alert | Bbettr inbox | One test alert sent to the alert webhook (no lead involved) |
| Monitor | Claude | One manual run of the monitor after the tests |

### After
- Claude lists every test contact ID and opportunity ID.
- You delete the eight contacts in GHL (deleting a contact removes its opportunities, so they
  leave pipeline and sales reports). Claude deletes nothing.
- Until deleted, the cards are recognisable by the business name `TEST DO NOT CALL n`; reps do
  not move them to Won or Lost.

---

## 7. Credentials and settings needed

| What | Where it goes | Who creates it |
|---|---|---|
| `ALERT_WEBHOOK_URL` | Vercel (Production) and GitHub secret | From the new "Website – technical alert" workflow |
| `MONITOR_GHL_TOKEN` | GitHub secret | New GHL private integration, read-only: View Contacts, View Opportunities |
| GA4 Measurement ID | Vercel `NEXT_PUBLIC_GA_MEASUREMENT_ID` | You |

None of these are stored in the repository.

## 8. Rollback
Production before this change: commit `51ef956`. To roll back, in Vercel → Deployments open
the `51ef956` production deployment → "Instant Rollback" (or "Promote to Production").
Nothing in GHL depends on the new code, so no GHL step is needed.

## Meta Pixel – site-wide (prepared 14 December 2026)

- The existing pixel (`2662434760785009`) is mounted once in the root layout (`components/funnel/meta-pixel.tsx`), so it covers every page. One initialisation per tab; one PageView per page (the first sent by our code, in-site navigations by Meta's own history handler – Meta drops repeat hand-sent PageViews).
- Lead (after GHL confirms) and WhatsApp Contact are unchanged. No new events.
- **Consent mode** – `NEXT_PUBLIC_META_CONSENT_MODE` (Vercel, build-time):
  - not set (default): the consent banner; nothing from Meta loads until "Allow".
  - `none`: banner-free. The pixel loads unless the visitor turned tracking off on the Privacy Policy page or the browser sends Global Privacy Control. **Do not set until the lawful basis and Meta's terms have been confirmed.**
- Visitors manage their choice on `/privacy-policy#cookies` (on/off control).
- The 12 legacy Event Setup Tool rules were deleted in Meta on 14 December 2026 (they caused the duplicate Lead). Automatic advanced matching is a Meta-side setting and was left as it is.
