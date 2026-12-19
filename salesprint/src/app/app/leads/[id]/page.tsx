import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { lead, leadEvents, meetings, money, questions } from "@/lib/data";
import { STAGES, fitBand, stageLabel } from "@/lib/framework";
import { Screen } from "@/components/page";
import { Badge, Card, PageHeader, Field, Notice, ago, fmtDate, initials } from "@/components/ui";
import { moveStage, updateLead, addTime, deleteLead } from "../../actions";

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const l = lead(ws.id, id);
  if (!l) notFound();
  const band = fitBand(l.fit_score);
  const answers = JSON.parse(l.answers || "{}") as Record<string, string>;
  const qs = l.form_id ? questions(l.form_id) : [];
  const ms = meetings(ws.id, l.id);
  const events = leadEvents(ws.id, l.id);

  return (
    <Screen coach="leads">
      <div className="mb-4 text-sm"><Link href="/app/leads" className="text-[var(--muted)] hover:underline">← Pipeline</Link></div>
      {sp.saved && <Notice>Saved.</Notice>}
      {sp.meeting && <Notice>Meeting completed and logged.</Notice>}
      <PageHeader
        title={l.name}
        subtitle={<span className="flex flex-wrap items-center gap-2">{l.email} <Badge tone="accent">{stageLabel(l.stage)}</Badge> <Badge tone={band.tone === "hot" ? "hot" : band.tone === "warm" ? "warn" : "cold"}>{band.label} · {l.fit_score}</Badge> <span>{l.minutes_committed} min committed</span></span>}
        action={l.stage !== "sale" && l.stage !== "lost" ? <Link href={`/app/meetings?lead=${l.id}`} className="btn btn-primary">Run meeting</Link> : undefined}
      />

      <Card title="Stage" className="mb-4">
        <div className="flex flex-wrap gap-2">
          {[...STAGES.map((s) => s.key), "lost"].map((k) => (
            <form key={k} action={moveStage}>
              <input type="hidden" name="lead_id" value={l.id} />
              <input type="hidden" name="stage" value={k} />
              <input type="hidden" name="back" value={`/app/leads/${l.id}`} />
              <button className={l.stage === k ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"} aria-pressed={l.stage === k}>{stageLabel(k)}</button>
            </form>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Next step and notes">
          <form action={updateLead} className="space-y-3">
            <input type="hidden" name="lead_id" value={l.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Next step"><input name="next_step" defaultValue={l.next_step ?? ""} className="input" placeholder="Book a call" /></Field>
              <Field label="Date"><input name="next_step_at" type="date" defaultValue={l.next_step_at ?? ""} className="input" /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email"><input name="email" defaultValue={l.email ?? ""} className="input" /></Field>
              <Field label="Deal value ($)"><input name="value" type="number" min={0} defaultValue={l.value_cents / 100 || ""} className="input" /></Field>
            </div>
            <Field label="Notes"><textarea name="notes" defaultValue={l.notes ?? ""} className="input" /></Field>
            <button className="btn btn-primary">Save</button>
          </form>
        </Card>

        <Card title="Time together" action={<span className="text-xs text-[var(--muted)]">Trust = time + positive interactions</span>}>
          <form action={addTime} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="lead_id" value={l.id} />
            <Field label="Minutes"><input name="minutes" type="number" min={1} max={600} defaultValue={30} className="input w-24" /></Field>
            <Field label="What"><input name="what" className="input w-56" placeholder="Webinar, call, group session…" /></Field>
            <button className="btn btn-secondary">Log time</button>
          </form>
          {qs.length > 0 && (
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <div className="label">Form answers</div>
              <dl className="space-y-2 text-sm">
                {qs.map((q) => (
                  <div key={q.id}>
                    <dt className="text-xs text-[var(--muted)]">{q.label}</dt>
                    <dd>{answers[q.id] ?? "—"}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Meetings (${ms.length})`}>
          {!ms.length ? (
            <p className="text-sm text-[var(--muted)]">No meetings yet.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {ms.map((m) => (
                <li key={m.id} className="rounded-lg border border-[var(--line)] p-3">
                  <div className="flex justify-between"><span className="font-medium">{fmtDate(m.held_at)}</span><Badge tone={m.outcome === "sale" ? "good" : m.outcome === "no" ? "bad" : "warn"}>{m.outcome === "sale" ? "Sale" : m.outcome === "no" ? "Not now" : "Follow-up"}</Badge></div>
                  {m.desired_reality && <p className="mt-1 text-[var(--muted)]">Wants: {m.desired_reality}</p>}
                  {m.outcome_note && <p className="mt-1">{m.outcome_note}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="History">
          <ul className="space-y-2 text-sm">
            {events.map((e, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>{e.type === "stage" ? `Moved to ${stageLabel((e.detail || "").replace("→ ", ""))}` : e.type === "created" ? `Became a lead (${e.detail})` : e.detail}</span>
                <span className="shrink-0 text-xs text-[var(--muted)]">{ago(e.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-6 flex items-center justify-between">
        <span className="text-xs text-[var(--muted)]">{initials(l.name)} · added {ago(l.created_at)}{l.stage === "sale" ? ` · ${money(l.value_cents)}` : ""}</span>
        <form action={deleteLead}>
          <input type="hidden" name="lead_id" value={l.id} />
          <button className="btn btn-danger btn-sm">Delete lead</button>
        </form>
      </div>
    </Screen>
  );
}
