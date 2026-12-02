/*
  Copy for the landing page (app/page.tsx, components/landing/*).

  Evidence rule: every claim here describes what the platform does, as stated on the
  previous landing page and in the app itself. No client names, results or figures are
  invented. Prices are the ones given by the Smiling Wolf team (Dec 2026); the lists of
  what each plan includes were written from the product's features and need sign-off.
*/

export const LANDING_NAV = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
] as const;

/** Where "Book a demo" leads. CHECK: swap for the real contact page or address. */
export const CONTACT = { label: "Contact Smiling Wolf", href: "https://www.smilingwolf.co.uk/" } as const;

export type AuraTone = "dawn" | "lagoon" | "dusk" | "ember" | "night" | "meadow";

export const STEPS: { title: string; body: string; tone: AuraTone }[] = [
  {
    title: "Brand",
    body: "Your logo, colours and typefaces are set up once and carried across every block.",
    tone: "dawn",
  },
  {
    title: "Build",
    body: "Pick the blocks the consultation needs – proposals, masterplan, survey – and add your content.",
    tone: "lagoon",
  },
  {
    title: "Map",
    body: "Put the plan on the interactive map and choose where people can leave comments.",
    tone: "dusk",
  },
  {
    title: "Launch",
    body: "Publish on your own domain. The site can be live the same day.",
    tone: "ember",
  },
  {
    title: "Listen",
    body: "Map comments and survey responses come in as people take part, ready to moderate and read.",
    tone: "meadow",
  },
];

export const FEATURES: { title: string; body: string; tag: string; tone: AuraTone }[] = [
  {
    tag: "Modular pages",
    title: "Built from ready-made blocks",
    body: "The proposals, the masterplan and the survey, put together from blocks designed for planning consultation.",
    tone: "dawn",
  },
  {
    tag: "Masterplan map",
    title: "Comments on the plan itself",
    body: "Residents drop a pin on the masterplan and comment on that exact spot. Your team sees feedback by location.",
    tone: "lagoon",
  },
  {
    tag: "Surveys",
    title: "Questions beside the proposals",
    body: "People answer with the plans in front of them, and responses appear as they arrive.",
    tone: "meadow",
  },
  {
    tag: "Your brand",
    title: "Your name on every page",
    body: "Your colours, typefaces and logo, at your own web address. Residents see your consultation, not ours.",
    tone: "dusk",
  },
  {
    tag: "Moderation",
    title: "Read before it goes live",
    body: "Comments wait for review before they show on the site, so you decide what appears.",
    tone: "ember",
  },
  {
    tag: "Results",
    title: "Findings you can share",
    body: "A live dashboard, a printable report and CSV downloads of every response.",
    tone: "night",
  },
];

export const COMPARISON = {
  usual: [
    "Boards in a PDF",
    "A survey on a separate site",
    "Comments arriving by email",
    "Weeks of web build",
  ],
  openplan: [
    "Proposals, map and survey on one site",
    "Comments pinned to the plan",
    "Moderated before they appear",
    "Live on your own domain in a day",
  ],
};

export type Plan = {
  name: string;
  price: string;
  unit: string;
  description: string;
  cta: string;
  featured?: boolean;
  includes: string[];
};

/** Prices from the Smiling Wolf team. £199 is per site, per month (confirmed Dec 2026). */
export const PLANS: Plan[] = [
  {
    name: "Single consultation",
    price: "£1,200",
    unit: "one-off",
    description: "One consultation site, set up and live on your own domain.",
    cta: "Book a demo",
    includes: [
      "One consultation site",
      "Every page block, the masterplan map and surveys",
      "Your brand on your own domain",
      "Dashboard, moderation and CSV downloads",
    ],
  },
  {
    name: "Ongoing",
    price: "£199",
    unit: "per site, per month",
    description: "Keep each consultation site live and up to date for as long as it runs.",
    cta: "Book a demo",
    featured: true,
    includes: [
      "Edit and publish pages yourself",
      "Moderate comments as they arrive",
      "Invite your team to the site",
      "Live results dashboard and report",
    ],
  },
  {
    name: "Programme",
    price: "POA",
    unit: "price on application",
    description: "For councils and developers running several schemes at once.",
    cta: "Talk to us",
    includes: [
      "Several consultation sites",
      "Access set per site for each team",
      "Every feature in the other plans",
      "A price shaped around your programme",
    ],
  },
];

export const FAQS: { q: string; a: string }[] = [
  {
    q: "How quickly can a consultation site go live?",
    a: "The same day. Your brand is set up once, the pages are built from ready-made blocks, and the site is published on your own domain.",
  },
  {
    q: "Can it carry our own brand and web address?",
    a: "Yes. Your colours, typefaces and logo appear on every page, at your own domain. Residents see your consultation, not ours.",
  },
  {
    q: "How do residents comment on the masterplan?",
    a: "They drop a pin on the interactive map and leave a comment on that exact spot. They can also see what others have said.",
  },
  {
    q: "Can we check comments before they are published?",
    a: "Yes. New comments wait for review in the moderation screen and only show on the site once you approve them.",
  },
  {
    q: "Can we take the results away?",
    a: "Yes. The dashboard shows responses as they arrive, and you can print a report or download every response as a CSV file.",
  },
];
