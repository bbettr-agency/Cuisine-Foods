/**
 * PRIVACY POLICY – content for /privacy-policy.
 *
 * Written from how this website and its enquiry forms actually work. It contains
 * NO invented company, legal or retention details: where the business has not yet
 * confirmed something, the text stays general and the item is listed in
 * `awaitingConfirmation` (shown in docs, not on the page).
 *
 * `reviewed` MUST stay false until Cuisine Foods has confirmed those items and the
 * policy has had legal review. While false, the page carries a "being finalised"
 * notice, is noindex and stays out of the sitemap. Set it to true to publish.
 */
export const privacyPolicy = {
  path: "/privacy-policy",
  reviewed: false,
  lastUpdated: "14 December 2026",
  awaitingConfirmation: [
    "Registered company name and registration number",
    "Information Officer's name and contact details",
    "Whether people who enquire are sent marketing messages, and by which channels",
    "How long enquiries and contact records are kept",
    "Meta 'Automatic advanced matching' is ON for the pixel (checked 14 Dec 2026) and section 6 discloses it – if it is switched off in Events Manager, remove that sentence",
    "Lawful basis under POPIA and Meta's Business Tools Terms for banner-free advertising tracking – confirm BEFORE setting NEXT_PUBLIC_META_CONSENT_MODE=none",
    "Whether Cuisine Foods uses Meta remarketing audiences built from website visitors (section 6 says it may)",
    "Written operator agreements with Bbettr Agency and GoHighLevel",
    "Review by a South African attorney",
  ],
} as const;

import { metaPixel } from "./quote-form";

/** Section 6 and its cross-references are worded for the pixel's consent mode, so the page always matches what the site does. */
const bannerFree = metaPixel.consentMode === "none";

export type PolicyBlock = string | { list: string[] } | { table: { head: [string, string]; rows: [string, string][] } };
export type PolicySection = { id: string; title: string; blocks: PolicyBlock[] };

export const privacySections: PolicySection[] = [
  {
    id: "who-we-are",
    title: "1. Who we are",
    blocks: [
      "This website is operated by Cuisine Foods (\"Cuisine Foods\", \"we\", \"us\"). Cuisine Foods is the responsible party for your personal information under the Protection of Personal Information Act 4 of 2013 (\"POPIA\").",
      "Our office addresses, telephone number and email address are shown below. Questions about this policy, and requests about your personal information, can be sent to our Information Officer using those details.",
    ],
  },
  {
    id: "scope",
    title: "2. What this policy covers",
    blocks: [
      "This policy explains what personal information we collect through this website, why we collect it, who we share it with and what rights you have. It applies to this website and to enquiries you send us through it, by WhatsApp, by phone or by email.",
    ],
  },
  {
    id: "what-we-collect",
    title: "3. Information we collect",
    blocks: [
      "Information you give us. When you request a bulk cooking oil quote or a used cooking oil collection, we ask for:",
      {
        list: [
          "your first name and your business name;",
          "your phone number and email address;",
          "your type of business;",
          "the oil you need and an estimated monthly volume, or an estimate of the used oil you produce;",
          "your province and, where applicable, your region and area.",
        ],
      },
      "If you use a WhatsApp button on this website, we first ask for your first name, last name, email address, phone number and province, so that the right person can pick up your chat. You can continue to WhatsApp without giving them.",
      "If you contact us by WhatsApp, phone or email, we also receive whatever you choose to tell us. We do not ask for identity numbers, payment card details or other special personal information through this website. Please do not send them through the enquiry forms.",
      "Campaign information. If you arrive from an advert or a link, the web address may carry campaign details (for example utm_source or utm_campaign) and click identifiers from advertising platforms (for example Meta's fbclid). If you submit an enquiry, these are saved with it, together with the page you first arrived on, so that we know which advert or link led to the enquiry.",
      "Technical information. Our hosting provider processes standard technical data needed to deliver the website, such as your IP address, your browser type and the pages requested.",
      bannerFree
        ? "Advertising measurement and remarketing. We use the Meta Pixel for this – see section 6, which also explains how to turn it off."
        : "Advertising measurement and remarketing. This happens only with your permission – see section 6.",
    ],
  },
  {
    id: "why",
    title: "4. Why we use your information",
    blocks: [
      {
        table: {
          head: ["Purpose", "Our basis under POPIA"],
          rows: [
            ["To respond to your enquiry, prepare a quotation or arrange a collection", "Your consent when you submit the form, and steps taken at your request before entering into a contract"],
            ["To pass your enquiry to the sales representative for your area", "As above"],
            ["To keep a record of enquiries and our dealings with you", "Our legitimate interest in running our business"],
            [
              "To understand which adverts and pages lead to enquiries, and to show our adverts to people who have visited this website",
              bannerFree ? "Our legitimate interest. You can object at any time (section 6)" : "Our legitimate interest; for the Meta Pixel, your consent",
            ],
            ["To protect the website and forms from spam and abuse", "Our legitimate interest"],
            ["To comply with legal obligations", "Compliance with law"],
          ],
        },
      },
      "We do not make decisions about you based solely on automated processing.",
      "We use the details you send us to respond to your enquiry. You may object at any time to receiving direct marketing from us, and any marketing message we send will tell you how to opt out.",
    ],
  },
  {
    id: "sharing",
    title: "5. Who we share your information with",
    blocks: [
      "We do not sell your personal information. We share it only with:",
      {
        list: [
          "our staff and sales representatives, so that the right person can contact you;",
          "GoHighLevel (HighLevel Inc.) – the customer relationship management system in which enquiries are stored;",
          "Bbettr Agency – our website and marketing agency, which built and maintains this website and helps administer that system;",
          "Vercel Inc. – website hosting;",
          `Meta Platforms – advertising measurement and remarketing through the Meta Pixel${bannerFree ? "" : ", only if you allow it"} (section 6), and WhatsApp if you choose to contact us that way;`,
          "authorities, where the law requires it.",
        ],
      },
      "Transfers outside South Africa. Some of these providers may store or process information on servers outside South Africa. Where that happens we rely on your consent, on the transfer being necessary to respond to your request, or on the provider being bound by agreements or laws that give protection substantially similar to POPIA, as section 72 of POPIA allows.",
    ],
  },
  {
    id: "cookies",
    title: "6. Cookies, the Meta Pixel and advertising",
    blocks: [
      "Essential storage. The website uses your browser's storage to remember your advertising choice (below) and, during a visit, the campaign information described in section 3. This does not track you across other websites.",
      bannerFree
        ? "The Meta Pixel. We advertise on Facebook and Instagram. To measure and improve that advertising, every page of this website uses the Meta Pixel, a small piece of code from Meta Platforms. It loads when you visit, unless you have turned advertising tracking off (see \"Your choices\" below) or your browser sends a Global Privacy Control signal."
        : "The Meta Pixel. We advertise on Facebook and Instagram. To measure and improve that advertising, this website uses the Meta Pixel, a small piece of code from Meta Platforms. It loads only if you choose \"Allow\" when we ask. If you choose \"No thanks\", it does not load and no advertising cookies are set.",
      "When the Meta Pixel is running, it is used for:",
      {
        list: [
          "Advertising cookies – it sets cookies in your browser (such as _fbp, and _fbc when you arrive from one of our Meta adverts) that recognise your browser on later visits;",
          "Conversion measurement – it tells Meta which pages of this website were viewed, which buttons were clicked and when an enquiry or a WhatsApp contact request was successfully sent, so that we can see which adverts lead to enquiries;",
          "Remarketing – Meta may use this information to show our adverts on Facebook and Instagram to people who have visited this website, and to people with similar interests.",
        ],
      },
      "Information shared with Meta. The pixel sends Meta the address of the page you are on, the page you came from, the time, your IP address, details of your browser and device, the cookie identifiers above and the events described above. When you send us a form on this website, Meta's code may also send Meta a hashed (scrambled) version of contact details typed into that form, such as your email address and phone number, which Meta uses to match the visit to a Facebook or Instagram account. Our own code does not send Meta your name, your business name or the details of your enquiry. Meta may combine what it receives with other information it holds about you; Meta's own privacy policy explains how.",
      "Your choices. You can manage advertising tracking in any of these ways:",
      {
        list: [
          "use the control below to turn advertising tracking on or off in this browser – it applies immediately and is remembered;",
          ...(bannerFree ? ["switch on Global Privacy Control in a browser that supports it – we treat that signal as a request not to be tracked;"] : ["choose \"No thanks\" when we ask;"]),
          "block or delete cookies in your browser's settings;",
          "change how Meta uses information from other websites for your adverts in the ad preferences of your Facebook or Instagram account.",
        ],
      },
      "Whatever you choose, your enquiry is handled in exactly the same way.",
      "Our standard enquiry form. If our own form is unavailable, we may show an enquiry form provided by GoHighLevel instead. That form is loaded from the provider and may use its own cookies and the Meta Pixel.",
    ],
  },
  {
    id: "retention",
    title: "7. How long we keep your information",
    blocks: [
      "We keep enquiry records for as long as needed to deal with your enquiry and to maintain our business relationship with you, and after that only for as long as the law requires or allows.",
    ],
  },
  {
    id: "security",
    title: "8. How we protect your information",
    blocks: [
      "We take reasonable technical and organisational steps to protect personal information against loss, damage and unauthorised access. Enquiries are sent over an encrypted connection.",
      "No method of transmission or storage is completely secure. If a security compromise affects your personal information, we will notify you and the Information Regulator as POPIA requires.",
    ],
  },
  {
    id: "your-rights",
    title: "9. Your rights",
    blocks: [
      "Under POPIA you may:",
      {
        list: [
          "ask whether we hold personal information about you and request a copy;",
          "ask us to correct or delete information that is inaccurate, out of date or no longer needed;",
          "object to our processing of your information on reasonable grounds;",
          "withdraw consent you have given (this does not affect what was done before you withdrew it);",
          "object at any time to direct marketing;",
          "complain to the Information Regulator (South Africa) – see inforegulator.org.za.",
        ],
      },
      "To exercise any of these rights, contact us using the details on this page. We may need to verify your identity before acting on a request.",
    ],
  },
  {
    id: "children",
    title: "10. Children",
    blocks: ["This website is intended for businesses. We do not knowingly collect personal information from children."],
  },
  {
    id: "links",
    title: "11. Links to other websites",
    blocks: ["This website links to other sites, including our social media pages and WhatsApp. We are not responsible for how those sites handle your information."],
  },
  {
    id: "changes",
    title: "12. Changes to this policy",
    blocks: ["We may update this policy from time to time. The date at the top of this page shows when it was last changed."],
  },
];
