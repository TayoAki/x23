// The sales-system framework the app implements, in one place: stages, defaults, targets and the
// coaching shown in the right sidebar. Based on the structure of Daniel Priestley's video "How to
// Build a Sales System That Prints Money" (Dec 2026); wording here is our own summary.

export const VIDEO_URL = "https://www.youtube.com/watch?v=-PWaoo-dV3Y";
export const chapterUrl = (seconds: number) => `${VIDEO_URL}&t=${seconds}s`;

export const STAGES = [
  { key: "lead", label: "Lead", hint: "Opted in through a form" },
  { key: "appointment", label: "Appointment", hint: "Committed time: a call, event or group" },
  { key: "presentation", label: "Presentation", hint: "Saw the offer and packages" },
  { key: "sale", label: "Sale", hint: "Paid" },
] as const;
export const LOST = { key: "lost", label: "Not now" } as const;
export type StageKey = (typeof STAGES)[number]["key"] | "lost";
export const stageLabel = (k: string) => (k === "lost" ? LOST.label : STAGES.find((s) => s.key === k)?.label ?? k);

export const FORM_KINDS = [
  { key: "assessment", label: "Assessment / scorecard", thanks: "Thanks! Your result is below. We'll be in touch with next steps." },
  { key: "event", label: "Event registration", thanks: "You're registered. Check your inbox for the details." },
  { key: "waitlist", label: "Waiting list", thanks: "You're on the list. You'll hear from us first when it opens." },
  { key: "offer", label: "Special offer", thanks: "Got it. We'll be in touch shortly about the offer." },
] as const;
export const formKindLabel = (k: string) => FORM_KINDS.find((f) => f.key === k)?.label ?? k;

export type Option = { label: string; score: number };
export type Question = { key: string; label: string; options: Option[] };

/** The three segmentation questions: situation, desired outcome, constraints. */
export const DEFAULT_QUESTIONS: Question[] = [
  {
    key: "situation",
    label: "Which best describes your current situation?",
    options: [
      { label: "Just getting started", score: 0 },
      { label: "Growing, but stuck", score: 20 },
      { label: "Established and ready to scale", score: 30 },
    ],
  },
  {
    key: "outcome",
    label: "Which best describes the outcome you're trying to achieve?",
    options: [
      { label: "Learn the basics first", score: 0 },
      { label: "A clear result in the next 3–6 months", score: 30 },
      { label: "Have it done for me", score: 20 },
    ],
  },
  {
    key: "constraint",
    label: "Do you have any constraints you're working to?",
    options: [
      { label: "A very tight budget", score: -30 },
      { label: "A tight timeframe", score: 10 },
      { label: "Getting the right outcome matters more than the budget", score: 30 },
      { label: "No major constraints", score: 20 },
    ],
  },
];

export const FIT_BASE = 20;
export function fitBand(score: number): { label: string; tone: "hot" | "warm" | "cold" } {
  if (score >= 60) return { label: "Strong fit", tone: "hot" };
  if (score >= 35) return { label: "Possible fit", tone: "warm" };
  return { label: "Low fit", tone: "cold" };
}

export const OBJECTION_CATEGORIES = [
  { key: "price", label: "Price", hint: "Too expensive, no payment plan or finance" },
  { key: "value", label: "Value", hint: "Outcome not big or fast enough" },
  { key: "trust", label: "Trust", hint: "Don't trust themselves yet, or you yet" },
  { key: "timing", label: "Timing", hint: "Not now" },
  { key: "other", label: "Other", hint: "" },
] as const;

export const CONTENT_KINDS = [
  { key: "short", label: "Short form", cadence: "Daily" },
  { key: "long", label: "Long form", cadence: "Monthly (6–60 min)" },
  { key: "campaign", label: "Campaign / offer", cadence: "Quarterly" },
] as const;

export const TRUST_KINDS = ["video", "podcast", "post", "webinar", "article", "other"] as const;

// Targets the dashboard measures against.
export const TARGETS = {
  trustHoursMin: 2,
  trustHoursMax: 7,
  exposures: 11,
  meetingsMin: 30,
  meetingsMax: 150,
  leadsPerSaleLow: 50,
  leadsPerSaleHigh: 150,
};

export const BELIEFS = [
  {
    key: "pushy",
    belief: "Sales is pushy or scammy",
    reframe: "Sales is a profession. The best brands train for it because helping people decide well is a service.",
  },
  {
    key: "control",
    belief: "I'm not in control of my sales",
    reframe: "You control your content, your explainer and your conversations. Own every result in the pipeline.",
  },
  {
    key: "imposter",
    belief: "I'm not good enough to sell this",
    reframe: "Do the reps. Expect to feel confident after 30–150 meetings, not before.",
  },
] as const;

export type Coach = { title: string; chapter: { label: string; seconds: number }; checklist: string[]; tips: string[] };

/** Right-sidebar coaching for each module. */
export const COACH: Record<string, Coach> = {
  dashboard: {
    title: "The whole system",
    chapter: { label: "What's a sales system?", seconds: 68 },
    checklist: ["Attention → warm lead (short, long, lead form)", "Lead → sale (LAPS)", "Every meeting follows one structure"],
    tips: ["Everything is downstream of lead generation", "The first sale is a commitment of time", "Learn how people buy before you scale it"],
  },
  offer: {
    title: "Sell it before you build it",
    chapter: { label: "Sell It Before You Build It", seconds: 192 },
    checklist: ["Name the outcome, not the product", "Package it: info + tools + service", "Three tiers plus a high anchor", "Guarantee the start or the outcome"],
    tips: ["A waiting list of buyers is a business; a warehouse of stock isn't", "Stay open: let what people buy decide what you build"],
  },
  content: {
    title: "Short form → long form → lead form",
    chapter: { label: "Short Form, Long Form, Lead Form", seconds: 424 },
    checklist: ["Every short post: who it's for, the outcome, what's new", "Long form opens with proof, then principles, then process", "Every long piece ends at a lead form", "Post from a personal brand"],
    tips: ["Post every day; batch it on one filming day a month", "People notice you around the 11th time they see you"],
  },
  forms: {
    title: "Segment every lead",
    chapter: { label: "Segment Your Leads", seconds: 961 },
    checklist: ["Ask their current situation", "Ask the outcome they want", "Ask their constraints", "Route tight budgets away from sales time"],
    tips: ["Online leads are mixed: plan for 50–150 leads per sale", "The form is a voluntary opt-in to a sales process"],
  },
  leads: {
    title: "LAPS: leads, appointments, presentations, sales",
    chapter: { label: "Book The Appointment", seconds: 1111 },
    checklist: ["Book a time commitment (call, event or group)", "Present the value explicitly", "Help them connect the dots", "Complete every meeting"],
    tips: ["Getting 10 more people a week to commit time changes everything", "Distraction kills more deals than price"],
  },
  meetings: {
    title: "Run the meeting",
    chapter: { label: "Set The Frame", seconds: 1669 },
    checklist: ["Rapport and an agenda", "Fill all three baskets", "Ask permission to share insights", "Insight → method → solution", "High anchor, then options", "Invite every objection", "Complete: pay, book or note"],
    tips: ["Ask what they've already tried", "Don't skip the obstacles basket"],
  },
  objections: {
    title: "Invite every objection",
    chapter: { label: "Invite Every Objection", seconds: 2150 },
    checklist: ["Log every objection you hear", "Find your recurring 3–7", "Write a best answer for each", "Guarantee against starting or failing"],
    tips: ["Objections are data on how people buy", "Price, value and trust cover most of them"],
  },
  trust: {
    title: "Earn 2–7 hours of trust",
    chapter: { label: "Earn Two To Seven Hours Of Trust", seconds: 1416 },
    checklist: ["Videos, podcasts, posts and webinars all count", "Aim for 2–7 hours a prospect can consume", "Send new leads through it"],
    tips: ["Trust = time + positive interactions", "It scales: it doesn't need to be you, live"],
  },
  mindset: {
    title: "Kill your limiting beliefs",
    chapter: { label: "Kill Your Limiting Beliefs", seconds: 2345 },
    checklist: ["Sales is a profession", "You're in control of the pipeline", "Do the reps: 30–150 meetings", "Write your 12-month goal"],
    tips: ["You can be right or have results", "Replace doubt with ambition"],
  },
  settings: {
    title: "Set up your workspace",
    chapter: { label: "Intro", seconds: 0 },
    checklist: ["Name your workspace", "Set your weekly time-commitment goal", "Set your meetings goal"],
    tips: ["Export your data any time as CSV"],
  },
};
