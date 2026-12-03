/**
 * META QUALIFIED-LEAD FEEDBACK – settings for /api/meta/qualified-lead.
 *
 * "QualifiedLead" means an actual converted customer: Bbettr adds the
 * `qualified lead` tag in GHL once a rep has closed the deal, a GHL workflow
 * calls our endpoint, and the endpoint sends ONE QualifiedLead event to Meta.
 * It never sends the website's Lead event.
 */
export const metaConversions = {
  /** Existing Cuisine Foods dataset (the same pixel the website uses). */
  datasetId: "2662434760785009",
  eventName: "QualifiedLead",
  /** Tag Bbettr applies by hand; the endpoint refuses contacts that do not carry it. */
  triggerTag: "qualified lead",
  /** Tag that records a LIVE conversion was sent for this customer – the durable "once only" record. */
  sentTag: "meta qualified lead sent",
  /** Separate marker for TEST events, so testing never blocks or fakes a live conversion. */
  testSentTag: "meta qualified lead test sent",
  /**
   * The six real sales pipelines. A contact only counts as converted when it has a
   * card in a Closed-Won stage (or with Won status) in one of THESE. The allocation
   * and reporting pipelines ("Reps (IGNORE)", "⭐ Cuisine Foods …") are not listed,
   * so a Won card there never qualifies.
   */
  salesPipelineIds: [
    "MOSk6Bm9LqOSsUSLUIB3", // Andrew's Sales
    "RykmAca1cDgZPmOLGXN6", // Exsevia's Sales
    "kuGPz2NytsPOKftT37AY", // Luewelin's Sales
    "wqdbVUe7rGqKfY2sqfBX", // Marina's Sales
    "2Z0trFpC49Fovpg22YX8", // Paul's Sales
    "Vvn8QgGPtcYwGZoGA64K", // Schalk's Sales
  ],
  /** Stage names that mean "won" ("Closed - Won", "Closed- Won"). */
  wonStagePattern: /closed\s*-?\s*won/i,
  /** Meta rejects events older than this, so we refuse rather than re-date them. */
  maxEventAgeDays: 7,
} as const;
