# Meta QualifiedLead feedback

**Status: built and tested against local stand-ins with synthetic data. Not connected to Meta,
not deployed to production, GHL workflow not published. No real customer data has been sent.**

Flow: Bbettr adds the `qualified lead` tag in GHL → the "Facebook Api" workflow calls
`POST /api/meta/qualified-lead` → the site confirms the customer and sends one `QualifiedLead`
event to dataset `2662434760785009`.

## Why not a GHL Custom Webhook straight to Meta
GHL's webhook action cannot SHA-256 hash email and phone, cannot read the real Closed-Won time,
cannot check which pipeline the win is in, and has no memory to stop a second send. Meta's token
would also sit inside the workflow. So the workflow calls our own endpoint instead.

## What the endpoint does
1. Rejects any request without the shared secret (`Authorization: Bearer …`).
2. Takes only a contact id; reads everything else from GHL itself.
3. Requires the `qualified lead` tag AND a card in a Closed-Won stage (or Won status) in one
   of the six rep sales pipelines. Allocation and reporting pipelines never qualify.
4. Uses the real conversion time (status change if Won status, else the move into Closed-Won).
   Older than 7 days → refused (`conversion_too_old`); it is never re-dated.
5. Sends hashed email, phone, first/last name, country, an external id, and `fbc` / `fbp`
   (from GHL's tracking, the "Website attribution" field, or built from the stored click id).
6. Claims the customer BEFORE sending by adding a marker tag: `meta qualified lead sent` for
   live events, `meta qualified lead test sent` for test events. A contact carrying the marker
   is never sent again. If the marker cannot be saved, nothing is sent.
7. Reports success only when Meta confirms `events_received` of at least 1. Otherwise the
   marker is removed again so the customer can be retried.
8. Logs Meta's HTTP status, `events_received`, `messages` and `fbtrace_id` – never tokens or
   customer details.

Test events never count as live: a contact tested with a test code can still be sent for real.

## Vercel variables (server-only)
| Variable | Purpose |
|---|---|
| `META_QL_WEBHOOK_SECRET` | Shared secret, 24+ characters; the same value goes in the GHL webhook header |
| `META_CAPI_ACCESS_TOKEN` | Conversions API token for the dataset |
| `META_TEST_EVENT_CODE` | While set, events are Meta TEST events |
| `META_QL_LIVE` | `true` to send real events without a test code – only after consent is settled |
| `GHL_API_TOKEN` | Existing token; needs **View Opportunities** added |

## GHL workflow "Facebook Api"
- Trigger: Contact Tag → Tag Added → `qualified lead`. Allow re-entry: off.
- Remove the Meta Conversion API action (its "Lead Event" type is for Instant Form leads).
- Add a Custom Webhook action: `POST https://<site>/api/meta/qualified-lead`,
  header `Authorization: Bearer <META_QL_WEBHOOK_SECRET>`, header `Content-Type: application/json`,
  body `{"contactId":"{{contact.id}}"}`.

## Responses
`sent`, `duplicate` (200) · `unauthorised` (401) · `not_tagged` (409) · `not_converted`,
`conversion_too_old`, `no_match_data` (422) · `not_enabled`, `not_configured` (503) ·
`meta_unconfirmed`, `meta_unconfirmed_marker_stuck`, `ghl_unavailable` (502) · `in_progress` (409).

## Open points
- Action source is `system_generated` (changeable with `META_QL_ACTION_SOURCE`). Whether Meta
  lets a website campaign optimise on it must be checked in Events Manager.
- Graph API version defaults to `v25.0`; confirm the current version when the token is created.
- The 43 historical customers must NOT be tagged: all are older than 7 days and would be refused.
