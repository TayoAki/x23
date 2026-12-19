import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { leads, metrics, money } from "@/lib/data";
import { STAGES, fitBand, stageLabel } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Badge, Card, PageHeader, Empty, Field, Notice, fmtDate, ago, Callout } from "@/components/ui";
import { createLead, moveStage } from "../actions";
import { nextBestAction } from "@/lib/data";

const NEXT: Record<string, string> = { lead: "appointment", appointment: "presentation", presentation: "sale" };
const NEXT_LABEL: Record<string, string> = { lead: "Booked time", appointment: "Presented", presentation: "Won" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["pipeline", "list", "add"]);
  const all = leads(ws.id);
  const m = metrics(ws.id);
  const nba = nextBestAction(ws.id);

  return (
    <Screen coach="leads" active={tab} tabs={tabsFor("/app/leads", [["pipeline", "Pipeline"], ["list", "All leads"], ["add", "Add a lead"]])}>
      {tab === "pipeline" && (
        <>
          <PageHeader
            title="Pipeline"
            subtitle={`Move each lead one step at a time. ${m.commitsWeek} of your ${ws.weekly_time_goal} time commitments this week.`}
            action={<Link href="/app/leads?tab=add" className="btn btn-primary">Add lead</Link>}
          />
          <div className="grid gap-3 lg:grid-cols-4">
            {STAGES.map((st) => {
              const col = all.filter((l) => l.stage === st.key).sort((a, b) => b.fit_score - a.fit_score || b.created_at.localeCompare(a.created_at));
              return (
                <div key={st.key} className="flex min-h-40 flex-col rounded-xl border border-[var(--line)] bg-slate-50/70">
                  <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2">
                    <span className="text-sm font-semibold">{st.label}</span>
                    <Badge>{col.length}</Badge>
                  </div>
                  <div className="space-y-2 p-2">
                    {col.slice(0, 25).map((l) => {
                      const band = fitBand(l.fit_score);
                      return (
                        <div key={l.id} className="rounded-lg border border-[var(--line)] bg-white p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <Link href={`/app/leads/${l.id}`} className="truncate text-sm font-medium hover:underline">{l.name}</Link>
                            <Badge tone={band.tone === "hot" ? "hot" : band.tone === "warm" ? "warn" : "cold"}>{l.fit_score}</Badge>
                          </div>
                          <div className="mt-1 text-xs text-[var(--muted)]">
                            {st.key === "sale" ? money(l.value_cents) : l.next_step_at ? `${l.next_step || "Next step"} · ${fmtDate(l.next_step_at)}` : `Added ${ago(l.created_at)}`}
                            {l.minutes_committed ? ` · ${l.minutes_committed} min` : ""}
                          </div>
                          {NEXT[st.key] && (
                            <div className="mt-2 flex gap-1">
                              {st.key === "presentation" ? (
                                <Link href={`/app/meetings?lead=${l.id}`} className="btn btn-secondary btn-sm flex-1">Run meeting</Link>
                              ) : (
                                <form action={moveStage} className="flex-1">
                                  <input type="hidden" name="lead_id" value={l.id} />
                                  <input type="hidden" name="stage" value={NEXT[st.key]} />
                                  <input type="hidden" name="back" value="/app/leads" />
                                  <button className="btn btn-secondary btn-sm w-full">{NEXT_LABEL[st.key]} <ArrowRight size={12} /></button>
                                </form>
                              )}
                              <form action={moveStage}>
                                <input type="hidden" name="lead_id" value={l.id} />
                                <input type="hidden" name="stage" value="lost" />
                                <input type="hidden" name="back" value="/app/leads" />
                                <button className="btn btn-ghost btn-sm" title="Not now" aria-label={`Mark ${l.name} as not now`}>✕</button>
                              </form>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {col.length > 25 && <div className="px-1 text-xs text-[var(--muted)]">+{col.length - 25} more in All leads</div>}
                    {!col.length && <div className="p-3 text-center text-xs text-[var(--muted)]">Nobody here yet</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <Callout title={nba.title} detail={nba.detail} href={nba.href} cta={nba.cta} />
        </>
      )}

      {tab === "list" && (
        <>
          <PageHeader title="All leads" subtitle="Best fit first within each stage. Low-fit leads (tight budgets, unrealistic outcomes) shouldn't take your sales time." action={<a href="/api/export" className="btn btn-secondary">Export CSV</a>} />
          {!all.length ? (
            <Empty title="No leads yet">Share a lead form, or add one by hand.</Empty>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-[var(--muted)]">
                  <tr><th className="pb-2">Name</th><th className="pb-2">Stage</th><th className="pb-2">Fit</th><th className="pb-2">Time</th><th className="pb-2">Source</th><th className="pb-2">Next step</th><th className="pb-2">Added</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {all.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2"><Link href={`/app/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link><div className="text-xs text-[var(--muted)]">{l.email}</div></td>
                      <td>{stageLabel(l.stage)}</td>
                      <td><Badge tone={fitBand(l.fit_score).tone === "hot" ? "hot" : fitBand(l.fit_score).tone === "warm" ? "warn" : "cold"}>{l.fit_score} · {fitBand(l.fit_score).label}</Badge></td>
                      <td className="tabular-nums">{l.minutes_committed} min</td>
                      <td className="text-[var(--muted)]">{l.source}</td>
                      <td>{l.next_step_at ? `${l.next_step || ""} ${fmtDate(l.next_step_at)}` : "—"}</td>
                      <td className="text-[var(--muted)]">{ago(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      {tab === "add" && (
        <>
          <PageHeader title="Add a lead" subtitle="For referrals, DMs and people you met. Leads from your forms arrive on their own." />
          {sp.error && <Notice tone="bad">Give the lead a name.</Notice>}
          <Card className="max-w-xl">
            <form action={createLead} className="space-y-4">
              <Field label="Name"><input name="name" className="input" required /></Field>
              <Field label="Email"><input name="email" type="email" className="input" /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Source"><input name="source" className="input" placeholder="Referral, event, DM…" /></Field>
                <Field label="Fit score (0–100)" hint="Your judgment of fit: situation, outcome, constraints"><input name="fit_score" type="number" min={0} max={100} defaultValue={50} className="input" /></Field>
              </div>
              <Field label="Notes"><textarea name="notes" className="input" /></Field>
              <button className="btn btn-primary">Add lead</button>
            </form>
          </Card>
        </>
      )}
    </Screen>
  );
}
