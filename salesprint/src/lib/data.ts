// Read models for every screen. All queries are scoped to one workspace.
import "server-only";
import { all, get } from "./db";
import { STAGES, TARGETS, type Option, type Question } from "./framework";

export type Lead = {
  id: string; name: string; email: string | null; source: string | null; stage: string; fit_score: number;
  answers: string; minutes_committed: number; next_step: string | null; next_step_at: string | null;
  value_cents: number; notes: string | null; created_at: string; updated_at: string; stage_changed_at: string; form_id: string | null;
};
export type Form = { id: string; slug: string; kind: string; title: string; intro: string | null; active: number; created_at: string; leads?: number };
export type Offer = { id: string; name: string; promise: string | null; audience: string | null; guarantee_start: string | null; guarantee_outcome: string | null };
export type Pkg = { id: string; offer_id: string; tier: string; name: string; price_cents: number; includes: string; sort: number };
export type Meeting = {
  id: string; lead_id: string; lead_name?: string; held_at: string; rapport: string | null; current_reality: string | null; desired_reality: string | null;
  obstacles: string | null; tried_before: string | null; formed_opinion: string | null; insight: string | null; method: string | null;
  package_id: string | null; outcome: string; outcome_note: string | null; follow_up_at: string | null;
};
export type Objection = { id: string; text: string; category: string; response: string | null; count: number };
export type Content = {
  id: string; kind: string; title: string; planned_for: string | null; status: string; audience: string | null; outcome: string | null;
  value_add: string | null; proof: string | null; principles: string | null; process: string | null; form_id: string | null; url: string | null;
};
export type Asset = { id: string; kind: string; title: string; url: string | null; minutes: number };

const today = () => new Date().toISOString().slice(0, 10);
const shortDate = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const since = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format((cents || 0) / 100);

export function leads(ws: string, stage?: string): Lead[] {
  return stage
    ? all<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND stage = ? ORDER BY fit_score DESC, created_at DESC", ws, stage)
    : all<Lead>("SELECT * FROM leads WHERE workspace_id = ? ORDER BY created_at DESC", ws);
}

export function lead(ws: string, leadId: string): Lead | undefined {
  return get<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND id = ?", ws, leadId);
}

export function leadEvents(ws: string, leadId: string) {
  return all<{ type: string; detail: string | null; at: string }>("SELECT type, detail, at FROM lead_events WHERE workspace_id = ? AND lead_id = ? ORDER BY at DESC", ws, leadId);
}

export function stageCounts(ws: string): Record<string, number> {
  const rows = all<{ stage: string; n: number }>("SELECT stage, COUNT(*) n FROM leads WHERE workspace_id = ? GROUP BY stage", ws);
  const out: Record<string, number> = { lead: 0, appointment: 0, presentation: 0, sale: 0, lost: 0 };
  for (const r of rows) out[r.stage] = r.n;
  return out;
}

export function forms(ws: string): Form[] {
  return all<Form>(
    "SELECT f.*, (SELECT COUNT(*) FROM leads l WHERE l.form_id = f.id) leads FROM forms f WHERE f.workspace_id = ? ORDER BY f.created_at",
    ws,
  );
}

export function form(ws: string, formId: string): Form | undefined {
  return get<Form>("SELECT * FROM forms WHERE workspace_id = ? AND id = ?", ws, formId);
}

export function formBySlug(slug: string): (Form & { workspace_id: string; workspace_name: string }) | undefined {
  return get("SELECT f.*, w.name workspace_name FROM forms f JOIN workspaces w ON w.id = f.workspace_id WHERE f.slug = ?", slug);
}

export function questions(formId: string): (Question & { id: string })[] {
  return all<{ id: string; key: string; label: string; options: string }>("SELECT * FROM form_questions WHERE form_id = ? ORDER BY sort", formId).map((q) => ({
    id: q.id,
    key: q.key,
    label: q.label,
    options: JSON.parse(q.options) as Option[],
  }));
}

export function offer(ws: string): Offer | undefined {
  return get<Offer>("SELECT * FROM offers WHERE workspace_id = ? ORDER BY created_at LIMIT 1", ws);
}

export function packages(ws: string): Pkg[] {
  return all<Pkg>("SELECT * FROM packages WHERE workspace_id = ? ORDER BY sort", ws);
}

export function meetings(ws: string, leadId?: string): Meeting[] {
  return leadId
    ? all<Meeting>("SELECT m.*, l.name lead_name FROM meetings m JOIN leads l ON l.id = m.lead_id WHERE m.workspace_id = ? AND m.lead_id = ? ORDER BY held_at DESC", ws, leadId)
    : all<Meeting>("SELECT m.*, l.name lead_name FROM meetings m JOIN leads l ON l.id = m.lead_id WHERE m.workspace_id = ? ORDER BY held_at DESC", ws);
}

export function objections(ws: string): Objection[] {
  return all<Objection>("SELECT * FROM objections WHERE workspace_id = ? ORDER BY count DESC, created_at", ws);
}

export function content(ws: string, kind?: string): Content[] {
  return kind
    ? all<Content>("SELECT * FROM content WHERE workspace_id = ? AND kind = ? ORDER BY planned_for", ws, kind)
    : all<Content>("SELECT * FROM content WHERE workspace_id = ? ORDER BY planned_for", ws);
}

export function assets(ws: string): Asset[] {
  return all<Asset>("SELECT * FROM trust_assets WHERE workspace_id = ? ORDER BY created_at DESC", ws);
}

export function metrics(ws: string) {
  const c = stageCounts(ws);
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const sales = c.sale;
  const leadsWeek = get<{ n: number }>("SELECT COUNT(*) n FROM leads WHERE workspace_id = ? AND created_at >= ?", ws, since(7))!.n;
  const commitsWeek = get<{ n: number }>(
    "SELECT COUNT(DISTINCT lead_id) n FROM lead_events WHERE workspace_id = ? AND type = 'stage' AND detail = '→ appointment' AND at >= ?",
    ws,
    since(7),
  )!.n;
  const meetingsDone = get<{ n: number }>("SELECT COUNT(*) n FROM meetings WHERE workspace_id = ?", ws)!.n;
  const decided = sales + c.lost;
  const revenue = get<{ v: number }>("SELECT COALESCE(SUM(value_cents), 0) v FROM leads WHERE workspace_id = ? AND stage = 'sale'", ws)!.v;
  const minutes = get<{ m: number }>("SELECT COALESCE(SUM(minutes), 0) m FROM trust_assets WHERE workspace_id = ?", ws)!.m;
  const shortDays = get<{ n: number }>(
    "SELECT COUNT(DISTINCT planned_for) n FROM content WHERE workspace_id = ? AND kind = 'short' AND status = 'published' AND planned_for >= ? AND planned_for <= ?",
    ws,
    since(6).slice(0, 10),
    today(),
  )!.n;
  const longMonth = get<{ n: number }>(
    "SELECT COUNT(*) n FROM content WHERE workspace_id = ? AND kind = 'long' AND status = 'published' AND planned_for >= ?",
    ws,
    since(30).slice(0, 10),
  )!.n;
  const campaignQuarter = get<{ n: number }>(
    "SELECT COUNT(*) n FROM content WHERE workspace_id = ? AND kind = 'campaign' AND planned_for >= ? AND planned_for <= ?",
    ws,
    since(45).slice(0, 10),
    new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10),
  )!.n;
  const fitAvg = get<{ v: number | null }>("SELECT AVG(fit_score) v FROM leads WHERE workspace_id = ? AND created_at >= ?", ws, since(30))!.v;
  return {
    stages: c,
    total,
    sales,
    leadsWeek,
    commitsWeek,
    meetingsDone,
    revenue,
    leadsPerSale: sales ? Math.round(total / sales) : null,
    closeRate: decided ? Math.round((sales / decided) * 100) : null,
    trustHours: Math.round((minutes / 60) * 10) / 10,
    shortDays,
    longMonth,
    campaignQuarter,
    fitAvg: fitAvg === null ? null : Math.round(fitAvg),
  };
}

export type Notice = { id: string; tone: "urgent" | "info"; title: string; detail: string; href: string };

export function notices(ws: string): Notice[] {
  const out: Notice[] = [];
  for (const l of all<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND next_step_at IS NOT NULL AND next_step_at <= ? AND stage NOT IN ('sale','lost') ORDER BY next_step_at", ws, today())) {
    const overdue = (l.next_step_at || "") < today();
    out.push({ id: `step-${l.id}`, tone: overdue ? "urgent" : "info", title: `${overdue ? "Overdue" : "Due today"}: ${l.next_step || "Next step"}`, detail: `${l.name} · ${shortDate(l.next_step_at)}`, href: `/app/leads/${l.id}` });
  }
  for (const l of all<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND stage = 'lead' AND fit_score >= 60 AND created_at <= ? AND next_step_at IS NULL", ws, since(2))) {
    out.push({ id: `hot-${l.id}`, tone: "urgent", title: "Strong-fit lead waiting for an appointment", detail: `${l.name} · fit ${l.fit_score}`, href: `/app/leads/${l.id}` });
  }
  const postedToday = get<{ n: number }>("SELECT COUNT(*) n FROM content WHERE workspace_id = ? AND kind = 'short' AND planned_for = ? AND status IN ('scheduled','published')", ws, today())!.n;
  if (!postedToday) out.push({ id: "post-today", tone: "info", title: "Nothing posted or scheduled for today", detail: "Post every day: it's how you open the doors", href: "/app/content" });
  return out;
}

export function nextBestAction(ws: string): { title: string; detail: string; href: string; cta: string } {
  const n = notices(ws);
  const urgent = n.find((x) => x.tone === "urgent");
  if (urgent) return { title: urgent.title, detail: urgent.detail, href: urgent.href, cta: "Open lead" };
  const pres = get<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND stage = 'presentation' ORDER BY stage_changed_at LIMIT 1", ws);
  if (pres) return { title: `Help ${pres.name} decide`, detail: "They've seen the offer. Discuss and complete: pay, book or note.", href: `/app/meetings?lead=${pres.id}`, cta: "Run meeting" };
  const hot = get<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND stage = 'lead' ORDER BY fit_score DESC LIMIT 1", ws);
  if (hot) return { title: `Book a time commitment with ${hot.name}`, detail: `Fit score ${hot.fit_score}. The first sale is their time.`, href: `/app/leads/${hot.id}`, cta: "Open lead" };
  return { title: "Share your lead form", detail: "Everything is downstream of lead generation.", href: "/app/forms", cta: "Open forms" };
}

export function search(ws: string, q: string) {
  const like = `%${q.replace(/[%_]/g, "")}%`;
  return {
    leads: all<Lead>("SELECT * FROM leads WHERE workspace_id = ? AND (name LIKE ? OR email LIKE ? OR notes LIKE ?) ORDER BY updated_at DESC LIMIT 20", ws, like, like, like),
    content: all<Content>("SELECT * FROM content WHERE workspace_id = ? AND title LIKE ? LIMIT 10", ws, like),
    objections: all<Objection>("SELECT * FROM objections WHERE workspace_id = ? AND (text LIKE ? OR response LIKE ?) LIMIT 10", ws, like, like),
    forms: all<Form>("SELECT * FROM forms WHERE workspace_id = ? AND title LIKE ? LIMIT 10", ws, like),
  };
}

export const STAGE_ORDER = STAGES.map((s) => s.key);
export { TARGETS };

export function recentEvents(ws: string, limit = 30) {
  return all<{ type: string; detail: string | null; at: string; lead_id: string; name: string }>(
    "SELECT e.type, e.detail, e.at, e.lead_id, l.name FROM lead_events e JOIN leads l ON l.id = e.lead_id WHERE e.workspace_id = ? ORDER BY e.at DESC LIMIT ?",
    ws,
    limit,
  );
}
