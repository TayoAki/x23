"use server";
// Every mutation in the app. Each one re-checks the session and scopes writes to the caller's workspace.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { get, run, id, now, tx } from "@/lib/db";
import { addForm } from "@/lib/seed";
import { STAGES, type Option } from "@/lib/framework";
import { FREE_FORM_LIMIT, isPro } from "@/lib/plans";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const n = (fd: FormData, k: string, d = 0) => {
  const v = Number(String(fd.get(k) ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(v) ? v : d;
};
const nullable = (v: string) => (v === "" ? null : v);
const VALID_STAGES = new Set<string>([...STAGES.map((x) => x.key), "lost"]);

function done(path: string): never {
  revalidatePath("/app", "layout");
  return redirect(path);
}

// Leads ------------------------------------------------------------------------------------

function logEvent(ws: string, leadId: string, type: string, detail: string) {
  run("INSERT INTO lead_events (id, workspace_id, lead_id, type, detail, at) VALUES (?, ?, ?, ?, ?, ?)", id(), ws, leadId, type, detail, now());
}

export async function createLead(fd: FormData) {
  const { ws } = await requireUser();
  const name = s(fd, "name");
  if (!name) done("/app/leads?tab=add&error=name");
  const leadId = id();
  run(
    `INSERT INTO leads (id, workspace_id, name, email, source, stage, fit_score, notes, created_at, updated_at, stage_changed_at)
     VALUES (?, ?, ?, ?, ?, 'lead', ?, ?, ?, ?, ?)`,
    leadId, ws.id, name, nullable(s(fd, "email")), s(fd, "source") || "Manual", Math.max(0, Math.min(100, n(fd, "fit_score", 30))), nullable(s(fd, "notes")), now(), now(), now(),
  );
  logEvent(ws.id, leadId, "created", s(fd, "source") || "Manual");
  done(`/app/leads/${leadId}`);
}

export async function moveStage(fd: FormData) {
  const { ws } = await requireUser();
  const leadId = s(fd, "lead_id");
  const stage = s(fd, "stage");
  if (!VALID_STAGES.has(stage)) done("/app/leads");
  const l = get<{ stage: string }>("SELECT stage FROM leads WHERE id = ? AND workspace_id = ?", leadId, ws.id);
  if (l && l.stage !== stage) {
    run("UPDATE leads SET stage = ?, stage_changed_at = ?, updated_at = ? WHERE id = ? AND workspace_id = ?", stage, now(), now(), leadId, ws.id);
    logEvent(ws.id, leadId, "stage", `→ ${stage}`);
  }
  done(s(fd, "back") || "/app/leads");
}

export async function updateLead(fd: FormData) {
  const { ws } = await requireUser();
  const leadId = s(fd, "lead_id");
  run(
    "UPDATE leads SET next_step = ?, next_step_at = ?, notes = ?, value_cents = ?, email = ?, updated_at = ? WHERE id = ? AND workspace_id = ?",
    nullable(s(fd, "next_step")), nullable(s(fd, "next_step_at")), nullable(s(fd, "notes")), Math.round(n(fd, "value") * 100), nullable(s(fd, "email")), now(), leadId, ws.id,
  );
  done(`/app/leads/${leadId}?saved=1`);
}

export async function addTime(fd: FormData) {
  const { ws } = await requireUser();
  const leadId = s(fd, "lead_id");
  const minutes = Math.max(0, Math.min(600, n(fd, "minutes")));
  if (minutes) {
    run("UPDATE leads SET minutes_committed = minutes_committed + ?, updated_at = ? WHERE id = ? AND workspace_id = ?", minutes, now(), leadId, ws.id);
    logEvent(ws.id, leadId, "time", `+${minutes} min (${s(fd, "what") || "time together"})`);
  }
  done(`/app/leads/${leadId}`);
}

export async function deleteLead(fd: FormData) {
  const { ws } = await requireUser();
  const leadId = s(fd, "lead_id");
  tx(() => {
    run("DELETE FROM lead_events WHERE lead_id = ? AND workspace_id = ?", leadId, ws.id);
    run("DELETE FROM meetings WHERE lead_id = ? AND workspace_id = ?", leadId, ws.id);
    run("DELETE FROM leads WHERE id = ? AND workspace_id = ?", leadId, ws.id);
  });
  done("/app/leads?tab=list");
}

// Forms ------------------------------------------------------------------------------------

export async function createForm(fd: FormData) {
  const { ws } = await requireUser();
  const count = get<{ n: number }>("SELECT COUNT(*) n FROM forms WHERE workspace_id = ?", ws.id)!.n;
  if (!isPro(ws) && count >= FREE_FORM_LIMIT) done("/app/forms?error=limit");
  const formId = addForm(ws.id, s(fd, "kind") || "assessment", s(fd, "title") || "New form", s(fd, "intro"));
  done(`/app/forms?tab=edit&id=${formId}`);
}

export async function updateForm(fd: FormData) {
  const { ws } = await requireUser();
  const formId = s(fd, "form_id");
  run("UPDATE forms SET title = ?, intro = ?, kind = ?, active = ? WHERE id = ? AND workspace_id = ?", s(fd, "title") || "Untitled", nullable(s(fd, "intro")), s(fd, "kind") || "assessment", fd.get("active") ? 1 : 0, formId, ws.id);
  done(`/app/forms?tab=edit&id=${formId}&saved=1`);
}

/** Options are written one per line as "Label | score". */
function parseOptions(text: string): Option[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, score] = line.split("|").map((x) => x.trim());
      const v = Number(score);
      return { label: label || "Option", score: Number.isFinite(v) ? Math.max(-100, Math.min(100, v)) : 0 };
    })
    .slice(0, 8);
}

function ownsForm(ws: string, formId: string) {
  return Boolean(get("SELECT id FROM forms WHERE id = ? AND workspace_id = ?", formId, ws));
}

export async function saveQuestion(fd: FormData) {
  const { ws } = await requireUser();
  const formId = s(fd, "form_id");
  if (!ownsForm(ws.id, formId)) done("/app/forms");
  const qid = s(fd, "question_id");
  const options = parseOptions(s(fd, "options"));
  if (options.length < 2) done(`/app/forms?tab=edit&id=${formId}&error=options`);
  if (qid) {
    run("UPDATE form_questions SET label = ?, options = ? WHERE id = ? AND form_id = ?", s(fd, "label") || "Question", JSON.stringify(options), qid, formId);
  } else {
    const sort = get<{ m: number }>("SELECT COALESCE(MAX(sort), -1) + 1 m FROM form_questions WHERE form_id = ?", formId)!.m;
    run("INSERT INTO form_questions (id, form_id, key, label, options, sort) VALUES (?, ?, 'custom', ?, ?, ?)", id(), formId, s(fd, "label") || "Question", JSON.stringify(options), sort);
  }
  done(`/app/forms?tab=edit&id=${formId}&saved=1`);
}

export async function deleteQuestion(fd: FormData) {
  const { ws } = await requireUser();
  const formId = s(fd, "form_id");
  if (ownsForm(ws.id, formId)) run("DELETE FROM form_questions WHERE id = ? AND form_id = ?", s(fd, "question_id"), formId);
  done(`/app/forms?tab=edit&id=${formId}`);
}

export async function deleteForm(fd: FormData) {
  const { ws } = await requireUser();
  const formId = s(fd, "form_id");
  if (ownsForm(ws.id, formId)) {
    run("DELETE FROM form_questions WHERE form_id = ?", formId);
    run("DELETE FROM forms WHERE id = ? AND workspace_id = ?", formId, ws.id);
    run("UPDATE leads SET form_id = NULL WHERE form_id = ? AND workspace_id = ?", formId, ws.id);
  }
  done("/app/forms");
}

// Offer ------------------------------------------------------------------------------------

export async function updateOffer(fd: FormData) {
  const { ws } = await requireUser();
  run(
    "UPDATE offers SET name = ?, promise = ?, audience = ?, guarantee_start = ?, guarantee_outcome = ? WHERE id = ? AND workspace_id = ?",
    s(fd, "name") || "Your offer", nullable(s(fd, "promise")), nullable(s(fd, "audience")), nullable(s(fd, "guarantee_start")), nullable(s(fd, "guarantee_outcome")), s(fd, "offer_id"), ws.id,
  );
  done("/app/offer?saved=1");
}

export async function updatePackage(fd: FormData) {
  const { ws } = await requireUser();
  run(
    "UPDATE packages SET name = ?, price_cents = ?, includes = ? WHERE id = ? AND workspace_id = ?",
    s(fd, "name") || "Package", Math.round(n(fd, "price") * 100), s(fd, "includes"), s(fd, "package_id"), ws.id,
  );
  done("/app/offer?tab=packages&saved=1");
}

// Meetings ----------------------------------------------------------------------------------

export async function saveMeeting(fd: FormData) {
  const { ws } = await requireUser();
  const leadId = s(fd, "lead_id");
  const l = get<{ id: string; stage: string }>("SELECT id, stage FROM leads WHERE id = ? AND workspace_id = ?", leadId, ws.id);
  if (!l) done("/app/meetings?error=lead");
  const outcome = s(fd, "outcome");
  if (!["sale", "follow_up", "no"].includes(outcome)) done(`/app/meetings?lead=${leadId}&error=outcome`);
  const packageId = nullable(s(fd, "package_id"));
  const pkg = packageId ? get<{ price_cents: number; name: string }>("SELECT price_cents, name FROM packages WHERE id = ? AND workspace_id = ?", packageId, ws.id) : undefined;
  const followUp = nullable(s(fd, "follow_up_at"));
  if (outcome === "follow_up" && !followUp) done(`/app/meetings?lead=${leadId}&error=followup`);

  tx(() => {
    run(
      `INSERT INTO meetings (id, workspace_id, lead_id, held_at, rapport, current_reality, desired_reality, obstacles, tried_before, formed_opinion, insight, method, package_id, outcome, outcome_note, follow_up_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(), ws.id, leadId, now(), nullable(s(fd, "rapport")), nullable(s(fd, "current_reality")), nullable(s(fd, "desired_reality")), nullable(s(fd, "obstacles")),
      nullable(s(fd, "tried_before")), nullable(s(fd, "formed_opinion")), nullable(s(fd, "insight")), nullable(s(fd, "method")), packageId, outcome,
      nullable(s(fd, "outcome_note")), followUp, now(),
    );
    for (const oid of fd.getAll("objection_ids").map(String)) {
      run("UPDATE objections SET count = count + 1 WHERE id = ? AND workspace_id = ?", oid, ws.id);
    }
    const fresh = s(fd, "new_objection");
    if (fresh) {
      run("INSERT INTO objections (id, workspace_id, text, category, count, created_at) VALUES (?, ?, ?, ?, 1, ?)", id(), ws.id, fresh, s(fd, "new_objection_category") || "other", now());
    }
    const minutes = Math.max(0, Math.min(600, n(fd, "minutes", 45)));
    const stage = outcome === "sale" ? "sale" : outcome === "no" ? "lost" : "presentation";
    run(
      `UPDATE leads SET stage = ?, stage_changed_at = CASE WHEN stage = ? THEN stage_changed_at ELSE ? END, minutes_committed = minutes_committed + ?,
        value_cents = CASE WHEN ? = 'sale' THEN ? ELSE value_cents END, next_step = ?, next_step_at = ?, updated_at = ? WHERE id = ? AND workspace_id = ?`,
      stage, stage, now(), minutes, outcome, pkg ? pkg.price_cents : 0,
      outcome === "follow_up" ? "Follow-up meeting" : null, outcome === "follow_up" ? followUp : null, now(), leadId, ws.id,
    );
    logEvent(ws.id, leadId, "meeting", outcome === "sale" ? `Sale${pkg ? `: ${pkg.name}` : ""}` : outcome === "follow_up" ? `Follow-up on ${followUp}` : "Not now");
    if (l!.stage !== stage) logEvent(ws.id, leadId, "stage", `→ ${stage}`);
  });
  done(`/app/leads/${leadId}?meeting=1`);
}

// Objections -------------------------------------------------------------------------------

export async function saveObjection(fd: FormData) {
  const { ws } = await requireUser();
  const oid = s(fd, "objection_id");
  const text = s(fd, "text");
  if (!text) done("/app/objections");
  if (oid) {
    run("UPDATE objections SET text = ?, category = ?, response = ? WHERE id = ? AND workspace_id = ?", text, s(fd, "category") || "other", nullable(s(fd, "response")), oid, ws.id);
  } else {
    run("INSERT INTO objections (id, workspace_id, text, category, response, count, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)", id(), ws.id, text, s(fd, "category") || "other", nullable(s(fd, "response")), now());
  }
  done("/app/objections?saved=1");
}

export async function bumpObjection(fd: FormData) {
  const { ws } = await requireUser();
  run("UPDATE objections SET count = count + 1 WHERE id = ? AND workspace_id = ?", s(fd, "objection_id"), ws.id);
  done("/app/objections");
}

export async function deleteObjection(fd: FormData) {
  const { ws } = await requireUser();
  run("DELETE FROM objections WHERE id = ? AND workspace_id = ?", s(fd, "objection_id"), ws.id);
  done("/app/objections");
}

// Content ----------------------------------------------------------------------------------

export async function saveContent(fd: FormData) {
  const { ws } = await requireUser();
  const cid = s(fd, "content_id");
  const kind = ["short", "long", "campaign"].includes(s(fd, "kind")) ? s(fd, "kind") : "short";
  const vals = [
    s(fd, "title") || "Untitled", nullable(s(fd, "planned_for")), s(fd, "status") || "idea", nullable(s(fd, "audience")), nullable(s(fd, "outcome")),
    nullable(s(fd, "value_add")), nullable(s(fd, "proof")), nullable(s(fd, "principles")), nullable(s(fd, "process")), nullable(s(fd, "form_id")), nullable(s(fd, "url")),
  ];
  if (cid) {
    run(
      "UPDATE content SET title = ?, planned_for = ?, status = ?, audience = ?, outcome = ?, value_add = ?, proof = ?, principles = ?, process = ?, form_id = ?, url = ? WHERE id = ? AND workspace_id = ?",
      ...vals, cid, ws.id,
    );
  } else {
    run(
      "INSERT INTO content (id, workspace_id, kind, title, planned_for, status, audience, outcome, value_add, proof, principles, process, form_id, url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      id(), ws.id, kind, ...vals, now(),
    );
  }
  done(`/app/content?tab=${kind}&saved=1`);
}

export async function setContentStatus(fd: FormData) {
  const { ws } = await requireUser();
  const status = ["idea", "scheduled", "published"].includes(s(fd, "status")) ? s(fd, "status") : "idea";
  run("UPDATE content SET status = ? WHERE id = ? AND workspace_id = ?", status, s(fd, "content_id"), ws.id);
  done(s(fd, "back") || "/app/content");
}

export async function deleteContent(fd: FormData) {
  const { ws } = await requireUser();
  run("DELETE FROM content WHERE id = ? AND workspace_id = ?", s(fd, "content_id"), ws.id);
  done(s(fd, "back") || "/app/content");
}

// Trust library ----------------------------------------------------------------------------

export async function saveAsset(fd: FormData) {
  const { ws } = await requireUser();
  const title = s(fd, "title");
  if (title) {
    run(
      "INSERT INTO trust_assets (id, workspace_id, kind, title, url, minutes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id(), ws.id, s(fd, "kind") || "video", title, nullable(s(fd, "url")), Math.max(0, Math.min(10000, n(fd, "minutes"))), now(),
    );
  }
  done("/app/trust?saved=1");
}

export async function deleteAsset(fd: FormData) {
  const { ws } = await requireUser();
  run("DELETE FROM trust_assets WHERE id = ? AND workspace_id = ?", s(fd, "asset_id"), ws.id);
  done("/app/trust");
}

// Mindset and settings ---------------------------------------------------------------------

export async function saveMindset(fd: FormData) {
  const { ws } = await requireUser();
  const beliefs = { pushy: Boolean(fd.get("pushy")), control: Boolean(fd.get("control")), imposter: Boolean(fd.get("imposter")) };
  run(
    "UPDATE workspaces SET goal_12m = ?, beliefs = ?, weekly_time_goal = ?, meetings_goal = ? WHERE id = ?",
    nullable(s(fd, "goal_12m")), JSON.stringify(beliefs), Math.max(1, Math.min(1000, n(fd, "weekly_time_goal", 10))), Math.max(1, Math.min(10000, n(fd, "meetings_goal", 150))), ws.id,
  );
  done(`/app/mindset?tab=${s(fd, "tab") || "beliefs"}&saved=1`);
}

export async function saveWorkspace(fd: FormData) {
  const { ws, user } = await requireUser();
  run("UPDATE workspaces SET name = ? WHERE id = ?", s(fd, "workspace") || ws.name, ws.id);
  if (s(fd, "name")) run("UPDATE users SET name = ? WHERE id = ?", s(fd, "name"), user.id);
  done("/app/settings?saved=1");
}
