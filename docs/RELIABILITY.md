# Production reliability – prepared changes (11 Dec 2026)

**Status: prepared on the development branch. Not deployed. No GHL workflow changed. No test lead sent.**

Everything here is inert until someone switches it on:

| Item | What switches it on | State today |
|---|---|---|
| WhatsApp attribution values in the webhook | Deploying the code (GHL ignores the two new values until they are mapped) | Not deployed |
| Repeat enquiries from existing contacts | Vercel variable `GHL_REPEAT_ENQUIRY_ENABLED=true` | Off |
| Failure alerts from the website | Vercel variable `ALERT_WEBHOOK_URL` | Off |
| Scheduled monitor | Merging to `main` (GitHub runs schedules from the default branch only) + two GitHub secrets | Off |
| Meta Lead event for WhatsApp | `WHATSAPP_META_EVENT = "Lead"` in `config/whatsapp-popup.ts` | "Contact" (unchanged) |
| Meta QualifiedLead | Separate approval | Off |

Manual rep allocation is Cuisine Foods' normal process. Nothing here changes it, and the
monitor treats a lead waiting for the allocator as a reminder, never as a failure.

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

## 2. Returning customers (repeat enquiries)

### Behaviour when switched on
1. The form asks GHL whether the email or phone already exists (as today).
2. Existing contact → the server adds a **note** with the enquiry (service, business, oil type,
   volume, location, date and time, attribution), then adds the tag **`cuisine-repeat-enquiry`**.
3. The visitor sees the normal thank-you.
4. Contact fields, existing tags, rep tag and every opportunity are untouched. The lead
   workflows do not run again and no opportunity is created by the website.

### Protection against duplicates and silent loss
- The same submission sent twice (double click, retry) is confirmed once and not repeated.
- A "returning" contact that this form created less than ten minutes ago is the same enquiry
  being retried: it is confirmed, with no note and no second alert.
- The note is written before the tag. If the note fails, the visitor sees the failure screen
  and the agency is alerted. If the tag fails, the note is already saved and the agency is
  alerted that the rep was not told.
- While the feature is **off**, a returning contact is still sent to the standard form, but
  the agency now gets an alert each time, so it is no longer silent.
- The monitor reports any contact still carrying `cuisine-repeat-enquiry` after 30 minutes
  (the alert workflow did not run).

### GHL: ONE new workflow, "Website – repeat enquiry alert" (nothing existing changes)
1. **Trigger:** Contact Tag → Tag Added → `cuisine-repeat-enquiry` (tag exists, ID `54Ya8V1NSc2W5zKODEGM`).
2. **Settings:** Allow re-entry = ON.
3. **If/Else on the contact's tags**, one branch per rep:
   `luewelin's lead`, `paul's lead`, `schalk's lead`, `marina's lead`, `andrew's lead`,
   `ettiene's lead`, plus Exsevia's tag if one is used.
   - Each branch: **Internal Notification** (email + app notification) to that user.
     Subject: `Existing customer sent a new website enquiry`.
     Body: `{{contact.name}} has sent a new enquiry through the website. The details are in the newest note on the contact.`
   - **None branch (no rep tag):** the same notification to the person who allocates leads.
4. **Last action on every branch:** Remove Contact Tag `cuisine-repeat-enquiry`.
5. No Create Opportunity action (see outstanding decision 2).

### Switching on
Publish the workflow, then set `GHL_REPEAT_ENQUIRY_ENABLED=true` on Vercel (Production) and
redeploy. Verify with test scenario 7. Remove the variable to switch off again.
Still unverified until that test: that the website's GHL token is allowed to add notes.

---

## 3. Monitoring

### Parts
| Part | Where it runs | Covers |
|---|---|---|
| `scripts/monitor.mjs --checks site` | GitHub Actions, hourly | Seven key pages load; http→https redirect; SSL certificate (alert under 14 days); quote form API health (token present, GHL accepts it); WhatsApp API configured |
| `scripts/monitor.mjs --checks crm` | GitHub Actions, weekdays 08:40 and 13:40 SAST | Website enquiries with no opportunity after 30 min; website enquiries saved without attribution; repeat-enquiry alerts not picked up; duplicate opportunities for one contact in one pipeline within 10 min; allocation queue |
| `lib/technical-alert.ts` | The website, at the moment a submission fails | Failed form and WhatsApp submissions, with the step and HTTP status |

Settings are in `monitor.config.json`.

### Two kinds of message
- **Technical failure** – something is broken. Sent as `website_technical_alert`; the GitHub run fails.
- **Allocation reminder** – a card has waited in a "⭐" pipeline for more than
  `thresholdWorkingHours` (default 9 = one working day, Mon–Fri 08:00–17:00 SAST; public
  holidays are not known). Sent as `allocation_reminder`; the run still passes.

Lead volume is never checked. Alerts contain counts, the failing step and GHL record IDs –
no names, emails or phone numbers. The repository is public, so run logs carry counts only.

### Where alerts go – GHL: ONE new workflow, "Website – technical alert"
1. **Trigger:** Inbound Webhook (new). Copy its URL – this is `ALERT_WEBHOOK_URL`.
2. **Create/Update Contact:** a fixed internal contact, e.g. first name `Website`, last name
   `Monitor`, email = a Bbettr monitoring address. (Used only so the notification has a contact
   to attach to; confirm in the test whether GHL needs it.)
3. **If/Else:** `{{inboundWebhookRequest.type}}` is `allocation_reminder`
   - Yes: Internal Notification (email) to the allocator and Bbettr.
     Subject `Leads waiting for allocation`, body `{{inboundWebhookRequest.details}}`.
   - No: Internal Notification (email) to Bbettr only.
     Subject `Cuisine Foods website: {{inboundWebhookRequest.summary}}`,
     body `{{inboundWebhookRequest.details}}` and `{{inboundWebhookRequest.time}}`.

If GHL itself is down this alert cannot be delivered; the failed GitHub run (GitHub emails the
workflow's owner) is the second channel.

### Verified
- Run read-only against production and GHL on 11 Dec: all checks passed.
- With thresholds lowered on a scratch copy it reported a missing page, two enquiries without
  attribution and one card in the allocation queue, and delivered both alert types to a local receiver.
- Working-hours arithmetic checked across a weekend and overnight.
- Not verifiable here: the SSL check (this environment is behind a proxy) – it runs on GitHub.

---

## 4. Meta: Lead event for WhatsApp enquiries (proposal, prepared, not active)

Today a confirmed popup submission sends `Contact`. Setting `WHATSAPP_META_EVENT = "Lead"` sends
the standard `Lead` event instead, under these rules (already in the code):

- Only after the server confirmed GHL accepted the enquiry. Never on a click, never on opening
  WhatsApp, never on "Continue to WhatsApp without submitting".
- Only with advertising consent (the pixel does not exist otherwise).
- Once per submission (event ID + session marker).
- At most one Lead per browser session: if the quote form already sent a Lead, the popup does
  not send a second one.
- `content_name: "whatsapp"` so the two sources can be told apart in Events Manager.
- The quote form's Lead event is unchanged.

Limit to know about: "accepted" means GHL's webhook answered 200. It does not prove the
workflow then created the contact; the monitor covers that side.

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

**Consent:** Google Consent Mode v2 with everything denied by default. `analytics_storage` is
granted only by an analytics choice; `ad_storage`, `ad_user_data` and `ad_personalization`
follow the existing advertising choice (`cf_ad_consent`), kept separate. This needs one extra
line or option in the existing consent banner, and the banner would have to appear on all
pages rather than only enquiry pages – a small visible change that needs approval
(outstanding decision 5).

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
  still recorded in the dataset, so it does not make a live event harmless. If a receipt check
  in Events Manager is wanted, do ONE extra consented submission while campaigns are paused
  and watch it arrive in Test Events (outstanding decision 4).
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
| 7 | Scenario 1's identity again on `/quote/buy` | Gauteng | 7a, repeat OFF: failure screen, standard form offered, agency alert. 7b, repeat ON (after its workflow is published): thank-you, note, rep notified once, tag removed, no new card |
| 8 | Scenario 1's identity on the WhatsApp popup | Gauteng | Source and attribution not overwritten, note added, new ⭐ card |

### What is recorded for each
| Outcome | Who checks | How |
|---|---|---|
| Contact created or untouched, fields, source, attribution, notes | Claude | GHL API, read-only |
| Opportunity: pipeline, stage, source, time created | Claude | GHL API, read-only |
| Workflow ran, which branch | You | Workflow → Execution logs / Enrollment history |
| Allocation | Allocator moves each card as usual | Claude reads time and target pipeline |
| Rep notification received | Each rep confirms by reply | – |
| Agency alerts (7a and one forced failure) | Bbettr inbox | – |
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
| `GHL_REPEAT_ENQUIRY_ENABLED=true` | Vercel (Production) | Only after §2's workflow is published |
| GA4 Measurement ID | Vercel `NEXT_PUBLIC_GA_MEASUREMENT_ID` | You |
| Bbettr monitoring email address; allocator's GHL user | Inside the two new GHL workflows | You |

None of these are stored in the repository.

## 8. Suggested order
1. Approve and deploy the code (everything stays off).
2. Build "Website – technical alert", add the two secrets and the Vercel variable → monitoring is live.
3. Run scenarios 1–6, 7a and 8.
4. Apply §1's changes to "Whatsapp Workflows" using the sample from scenario 5; repeat scenario 8.
5. Build "Website – repeat enquiry alert", switch repeat enquiries on, run 7b.
6. Decide on the Meta Lead switch; build GA4 once the Measurement ID is known.
