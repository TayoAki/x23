import Link from "next/link";
import { Users, CalendarClock, BadgeDollarSign, Repeat, Clock3, Megaphone } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { metrics, money, nextBestAction, recentEvents } from "@/lib/data";
import { STAGES, TARGETS, stageLabel } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Card, PageHeader, StatCard, Callout, Progress, ago, Empty } from "@/components/ui";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { user, ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["overview", "funnel", "activity"]);
  const m = metrics(ws.id);
  const nba = nextBestAction(ws.id);
  const first = user.name.split(" ")[0];

  return (
    <Screen coach="dashboard" active={tab} tabs={tabsFor("/app", [["overview", "Overview"], ["funnel", "Funnel"], ["activity", "Activity"]])}>
      {tab === "overview" && (
        <>
          <PageHeader title={`Hi ${first}, here's your system`} subtitle="Attention becomes warm leads, leads become sales, and every meeting runs the same way. These are the numbers that tell you which part needs work." />
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard
              href="/app/leads"
              icon={<Users size={20} />}
              label="Leads this week"
              value={m.leadsWeek}
              caption={m.leadsPerSale ? `${m.leadsPerSale} leads per sale (typical: ${TARGETS.leadsPerSaleLow}–${TARGETS.leadsPerSaleHigh})` : "No sales yet to compare against"}
            />
            <StatCard
              href="/app/leads"
              icon={<CalendarClock size={20} />}
              tone={m.commitsWeek >= ws.weekly_time_goal ? "good" : "warn"}
              label="Time commitments this week"
              value={`${m.commitsWeek} / ${ws.weekly_time_goal}`}
              caption="New appointments, events or groups. The first sale is their time."
            />
            <StatCard
              href="/app/leads?tab=list"
              icon={<BadgeDollarSign size={20} />}
              tone={m.sales ? "good" : "neutral"}
              label="Sales"
              value={money(m.revenue)}
              caption={`${m.sales} sale${m.sales === 1 ? "" : "s"}${m.closeRate !== null ? ` · ${m.closeRate}% of decisions` : ""}`}
            />
          </div>

          <h2 className="mb-2 mt-8 text-sm font-semibold">The habits behind the numbers</h2>
          <p className="mb-4 max-w-2xl text-sm text-[var(--muted)]">Post every day, publish long form monthly, run a campaign each quarter, build 2–7 hours of trust content, and do your reps: 30–150 sales meetings before it feels easy.</p>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title={<span className="flex items-center gap-2"><Megaphone size={15} /> Posting cadence</span>}>
              <div className="text-sm">{m.shortDays} of 7 days posted this week</div>
              <div className="mt-2"><Progress value={m.shortDays} max={7} tone={m.shortDays >= 6 ? "good" : "warn"} /></div>
              <div className="mt-3 text-xs text-[var(--muted)]">Long form this month: {m.longMonth} · Campaigns this quarter: {m.campaignQuarter}</div>
            </Card>
            <Card title={<span className="flex items-center gap-2"><Clock3 size={15} /> Trust library</span>}>
              <div className="text-sm">{m.trustHours}h of content a prospect can consume</div>
              <div className="mt-2"><Progress value={m.trustHours} max={TARGETS.trustHoursMax} tone={m.trustHours >= TARGETS.trustHoursMin ? "good" : "warn"} /></div>
              <div className="mt-3 text-xs text-[var(--muted)]">Target: {TARGETS.trustHoursMin}–{TARGETS.trustHoursMax} hours</div>
            </Card>
            <Card title={<span className="flex items-center gap-2"><Repeat size={15} /> Reps</span>}>
              <div className="text-sm">{m.meetingsDone} sales meetings run</div>
              <div className="mt-2"><Progress value={m.meetingsDone} max={ws.meetings_goal} /></div>
              <div className="mt-3 text-xs text-[var(--muted)]">Goal: {ws.meetings_goal}. Confidence comes after the reps, not before.</div>
            </Card>
          </div>
          <Callout title={nba.title} detail={nba.detail} href={nba.href} cta={nba.cta} />
        </>
      )}

      {tab === "funnel" && (
        <>
          <PageHeader title="LAPS funnel" subtitle="Leads → Appointments → Presentations → Sales. Look for the biggest drop: that's the stage to fix first." />
          <Card>
            <div className="space-y-4">
              {STAGES.map((st, i) => {
                const reached = STAGES.slice(i).reduce((a, x) => a + (m.stages[x.key] ?? 0), 0) + (i === 0 ? m.stages.lost : 0);
                const prev = i === 0 ? null : STAGES.slice(i - 1).reduce((a, x) => a + (m.stages[x.key] ?? 0), 0);
                return (
                  <div key={st.key}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium">{st.label} <span className="text-xs font-normal text-[var(--muted)]">{st.hint}</span></span>
                      <span className="tabular-nums">
                        {reached}
                        {prev ? <span className="ml-2 text-xs text-[var(--muted)]">{Math.round((reached / prev) * 100)}% of previous</span> : null}
                      </span>
                    </div>
                    <Progress value={reached} max={Math.max(1, m.total)} />
                  </div>
                );
              })}
            </div>
            <div className="mt-5 grid gap-3 border-t border-[var(--line)] pt-4 text-sm sm:grid-cols-3">
              <div><div className="text-xs text-[var(--muted)]">Leads per sale</div><div className="font-semibold">{m.leadsPerSale ?? "—"}</div></div>
              <div><div className="text-xs text-[var(--muted)]">Average fit (30 days)</div><div className="font-semibold">{m.fitAvg ?? "—"}</div></div>
              <div><div className="text-xs text-[var(--muted)]">Not now</div><div className="font-semibold">{m.stages.lost}</div></div>
            </div>
          </Card>
        </>
      )}

      {tab === "activity" && (
        <>
          <PageHeader title="Activity" subtitle="Everything that happened to your leads, newest first." />
          {(() => {
            const ev = recentEvents(ws.id);
            if (!ev.length) return <Empty title="No activity yet">Share a lead form or add a lead to get started.</Empty>;
            return (
              <Card>
                <ul className="divide-y divide-[var(--line)]">
                  {ev.map((e, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span>
                        <Link href={`/app/leads/${e.lead_id}`} className="font-medium hover:underline">{e.name}</Link>{" "}
                        <span className="text-[var(--muted)]">
                          {e.type === "stage" ? `moved to ${stageLabel((e.detail || "").replace("→ ", ""))}` : e.type === "created" ? `became a lead (${e.detail})` : e.detail}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-[var(--muted)]">{ago(e.at)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })()}
        </>
      )}
    </Screen>
  );
}
