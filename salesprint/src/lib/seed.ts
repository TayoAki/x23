// Starter content for a new workspace, and an optional demo dataset to explore the app with.
import "server-only";
import crypto from "node:crypto";
import { run, id, now } from "./db";
import { DEFAULT_QUESTIONS, FIT_BASE } from "./framework";

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const daysFromNow = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

export function slug(): string {
  return crypto.randomBytes(5).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "x");
}

export function addForm(wsId: string, kind: string, title: string, intro: string): string {
  const formId = id();
  run("INSERT INTO forms (id, workspace_id, slug, kind, title, intro, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", formId, wsId, slug(), kind, title, intro, now());
  DEFAULT_QUESTIONS.forEach((q, i) =>
    run("INSERT INTO form_questions (id, form_id, key, label, options, sort) VALUES (?, ?, ?, ?, ?, ?)", id(), formId, q.key, q.label, JSON.stringify(q.options), i),
  );
  return formId;
}

export function seedWorkspace(wsId: string, { demo }: { demo: boolean }) {
  const offerId = id();
  run(
    "INSERT INTO offers (id, workspace_id, name, promise, audience, guarantee_start, guarantee_outcome, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    offerId,
    wsId,
    "Your core offer",
    "The outcome you deliver, in one sentence",
    "Who it's for",
    "Not a fit after the first session? Full refund.",
    "",
    now(),
  );
  const pk = (tier: string, name: string, price: number, includes: string, sort: number) =>
    run("INSERT INTO packages (id, workspace_id, offer_id, tier, name, price_cents, includes, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id(), wsId, offerId, tier, name, price * 100, includes, sort);
  pk("anchor", "Done-for-you", 85000, "Everything in Gold\nWe run it with you for 12 months", 0);
  pk("gold", "Gold", 14000, "Weekly 1:1 sessions\nTemplates and software\nPriority support", 1);
  pk("silver", "Silver", 6000, "Monthly 1:1 sessions\nTemplates and software", 2);
  pk("bronze", "Bronze", 1500, "Self-guided program\nCommunity access", 3);

  const formId = addForm(wsId, "assessment", "How ready are you to scale?", "Answer three quick questions and we'll tell you where you stand.");
  const obj = (text: string, category: string, response: string, count = 0) =>
    run("INSERT INTO objections (id, workspace_id, text, category, response, count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", id(), wsId, text, category, response, count, now());
  obj("It's too expensive", "price", "Compare it with the cost of staying where you are. Payment plan available.", demo ? 6 : 0);
  obj("I'm not sure it will work for me", "trust", "Here's someone in your situation who did it. And the first-session guarantee covers you.", demo ? 4 : 0);
  obj("I need to think about it", "timing", "What would you need to know to decide? Let's book 15 minutes on Friday.", demo ? 3 : 0);

  if (!demo) return;

  // Demo data: a believable month in the system.
  const lead = (name: string, stage: string, fit: number, minutes: number, created: number, valueCents = 0, nextStepDays: number | null = null) => {
    const leadId = id();
    run(
      `INSERT INTO leads (id, workspace_id, form_id, name, email, source, stage, fit_score, answers, minutes_committed, next_step, next_step_at, value_cents, created_at, updated_at, stage_changed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      leadId, wsId, formId, name, `${name.split(" ")[0].toLowerCase()}@example.com`, "Assessment", stage, fit, "{}", minutes,
      nextStepDays === null ? null : stage === "lead" ? "Book a call" : "Follow up", nextStepDays === null ? null : daysFromNow(nextStepDays),
      valueCents, daysAgo(created), daysAgo(Math.max(0, created - 2)), daysAgo(Math.max(0, created - 2)),
    );
    run("INSERT INTO lead_events (id, workspace_id, lead_id, type, detail, at) VALUES (?, ?, ?, 'created', 'Form: Assessment', ?)", id(), wsId, leadId, daysAgo(created));
    if (stage !== "lead") run("INSERT INTO lead_events (id, workspace_id, lead_id, type, detail, at) VALUES (?, ?, ?, 'stage', ?, ?)", id(), wsId, leadId, `→ ${stage}`, daysAgo(Math.max(0, created - 2)));
    return leadId;
  };
  const people: [string, string, number, number, number, number?, (number | null)?][] = [
    ["Avery Stone", "lead", 75, 0, 1, 0, 1],
    ["Jordan Blake", "lead", 50, 0, 2, 0, 0],
    ["Riley Chen", "lead", 10, 0, 3],
    ["Morgan Diaz", "lead", 40, 0, 5, 0, -1],
    ["Casey Park", "lead", 80, 0, 6, 0, 2],
    ["Taylor Brooks", "appointment", 70, 60, 4, 0, 1],
    ["Quinn Rivera", "appointment", 60, 45, 6, 0, 3],
    ["Drew Foster", "appointment", 55, 90, 8],
    ["Sam Ortiz", "presentation", 85, 120, 9, 0, 2],
    ["Jamie Wells", "presentation", 65, 75, 12, 0, -2],
    ["Alex Moreno", "sale", 90, 150, 14, 1400000],
    ["Robin Hayes", "sale", 70, 120, 20, 600000],
    ["Parker Lee", "lost", 15, 30, 18],
  ];
  const ids = people.map((p) => lead(p[0], p[1], p[2], p[3], p[4], p[5] ?? 0, p[6] ?? null));
  for (let i = 0; i < 24; i++) lead(`Prospect ${i + 1}`, "lead", 5 + ((i * 17) % 60), 0, 3 + (i % 25));

  const meeting = (leadIdx: number, daysBack: number, outcome: string, note: string) =>
    run(
      `INSERT INTO meetings (id, workspace_id, lead_id, held_at, rapport, current_reality, desired_reality, obstacles, tried_before, formed_opinion, insight, method, outcome, outcome_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(), wsId, ids[leadIdx], daysAgo(daysBack), "Agenda set; liked their recent podcast episode",
      "Doing everything themselves; revenue flat for a year", "Double revenue in 12 months without working weekends",
      "No system for leads; no time", "Ran ads with an agency; leads were poor", "Thinks they need more content",
      "People who grow fastest fix lead flow before anything else", "Three steps: attention, conversion, delivery", outcome, note, daysAgo(daysBack),
    );
  meeting(10, 13, "sale", "Gold package, paid in full");
  meeting(11, 19, "sale", "Silver package");
  meeting(8, 2, "follow_up", "Wants to talk to their partner");
  meeting(9, 5, "follow_up", "Asked about a payment plan");
  meeting(12, 17, "no", "Tight budget right now");

  const content = (kind: string, title: string, status: string, plannedDays: number, extra: Record<string, string> = {}) =>
    run(
      `INSERT INTO content (id, workspace_id, kind, title, planned_for, status, audience, outcome, value_add, proof, principles, process, form_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(), wsId, kind, title, daysFromNow(plannedDays), status, extra.audience ?? null, extra.outcome ?? null, extra.value_add ?? null,
      extra.proof ?? null, extra.principles ?? null, extra.process ?? null, kind === "long" ? formId : null, now(),
    );
  for (let d = -6; d <= 0; d++) content("short", `Daily tip #${d + 7}`, "published", d, { audience: "Founders", outcome: "More leads", value_add: "One quick fix" });
  for (let d = 1; d <= 5; d++) content("short", `Daily tip #${d + 7}`, "scheduled", d, { audience: "Founders", outcome: "More leads", value_add: "One quick fix" });
  content("long", "Why your leads go cold (and the 3-step fix)", "published", -10, { proof: "Client story: 3x leads in 90 days", principles: "Attention, trust, opt-in", process: "How we work together, step by step" });
  content("long", "The 5-question scorecard every founder needs", "scheduled", 12);
  content("campaign", "Q1 founders' intake", "idea", 30);

  const asset = (kind: string, title: string, minutes: number) =>
    run("INSERT INTO trust_assets (id, workspace_id, kind, title, minutes, created_at) VALUES (?, ?, ?, ?, ?, ?)", id(), wsId, kind, title, minutes, now());
  asset("video", "Why your leads go cold", 24);
  asset("podcast", "Guest episode: building a pipeline", 48);
  asset("webinar", "Live workshop recording", 62);
  asset("post", "LinkedIn post series (10 posts)", 20);

  run(
    "UPDATE workspaces SET goal_12m = ?, beliefs = ? WHERE id = ?",
    "Double revenue and take every weekend off",
    JSON.stringify({ pushy: true, control: true, imposter: false }),
    wsId,
  );
}

export { FIT_BASE };
