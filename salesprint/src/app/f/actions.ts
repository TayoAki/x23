"use server";
// Public lead-form submission: no login. Creates a lead with a fit score from the answers.
import { redirect } from "next/navigation";
import { formBySlug, questions } from "@/lib/data";
import { run, id, now } from "@/lib/db";
import { FIT_BASE } from "@/lib/framework";

export async function submitPublicForm(fd: FormData) {
  const slug = String(fd.get("slug") ?? "");
  const f = formBySlug(slug);
  if (!f || !f.active) redirect(`/f/${slug}`);
  if (String(fd.get("company_website") ?? "")) redirect(`/f/${slug}/thanks`); // honeypot: bots fill every field
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`/f/${slug}?error=details`);

  const qs = questions(f.id);
  const answers: Record<string, string> = {};
  let score = FIT_BASE;
  for (const q of qs) {
    const idx = Number(fd.get(`q_${q.id}`));
    const opt = Number.isInteger(idx) ? q.options[idx] : undefined;
    if (!opt) redirect(`/f/${slug}?error=answers`);
    answers[q.id] = opt.label;
    score += opt.score;
  }
  score = Math.max(0, Math.min(100, score));
  const leadId = id();
  const t = now();
  run(
    `INSERT INTO leads (id, workspace_id, form_id, name, email, source, stage, fit_score, answers, created_at, updated_at, stage_changed_at)
     VALUES (?, ?, ?, ?, ?, ?, 'lead', ?, ?, ?, ?, ?)`,
    leadId, f.workspace_id, f.id, name, email, f.title, score, JSON.stringify(answers), t, t, t,
  );
  run("INSERT INTO lead_events (id, workspace_id, lead_id, type, detail, at) VALUES (?, ?, ?, 'created', ?, ?)", id(), f.workspace_id, leadId, `Form: ${f.title}`, t);
  redirect(`/f/${slug}/thanks?s=${score}`);
}
