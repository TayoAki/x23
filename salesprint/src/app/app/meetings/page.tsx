import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { leads, lead, meetings, objections, packages, offer, money } from "@/lib/data";
import { OBJECTION_CATEGORIES, fitBand } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Badge, Card, PageHeader, Empty, Field, Notice, fmtDate } from "@/components/ui";
import { saveMeeting } from "../actions";

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--line)] bg-white">
      <header className="flex items-start gap-3 border-b border-[var(--line)] px-4 py-3">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-600 text-xs font-semibold text-white">{n}</span>
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {hint && <p className="text-xs text-[var(--muted)]">{hint}</p>}
        </div>
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

function Script({ children }: { children: React.ReactNode }) {
  return <blockquote className="rounded-lg border-l-4 border-indigo-300 bg-indigo-50/60 px-3 py-2 text-sm text-indigo-950">{children}</blockquote>;
}

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["run", "history"]);
  const candidates = leads(ws.id).filter((l) => ["lead", "appointment", "presentation"].includes(l.stage));
  const chosen = sp.lead ? lead(ws.id, sp.lead) : undefined;
  const pkgs = packages(ws.id);
  const o = offer(ws.id);
  const objs = objections(ws.id);
  const history = meetings(ws.id);
  const errors: Record<string, string> = {
    outcome: "Pick how the meeting ended: every meeting gets completed.",
    followup: "A follow-up needs a date.",
    lead: "That lead wasn't found.",
  };

  return (
    <Screen coach="meetings" active={tab} tabs={tabsFor("/app/meetings", [["run", "Run a meeting"], ["history", `History (${history.length})`]])}>
      {tab === "run" && !chosen && (
        <>
          <PageHeader title="Run a sales meeting" subtitle="Pick who you're meeting. The runner walks you through the whole conversation and logs the outcome." />
          {!candidates.length ? (
            <Empty title="No open leads">Add a lead or share a lead form first.</Empty>
          ) : (
            <Card>
              <ul className="divide-y divide-[var(--line)]">
                {candidates
                  .sort((a, b) => ["presentation", "appointment", "lead"].indexOf(a.stage) - ["presentation", "appointment", "lead"].indexOf(b.stage) || b.fit_score - a.fit_score)
                  .slice(0, 40)
                  .map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-sm"><span className="font-medium">{l.name}</span> <span className="text-[var(--muted)]">· {l.stage} · fit {l.fit_score}</span></span>
                      <Link href={`/app/meetings?lead=${l.id}`} className="btn btn-secondary btn-sm">Start</Link>
                    </li>
                  ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {tab === "run" && chosen && (
        <>
          <div className="mb-4 text-sm"><Link href="/app/meetings" className="text-[var(--muted)] hover:underline">← Pick someone else</Link></div>
          <PageHeader title={`Meeting with ${chosen.name}`} subtitle={<span>Fit {chosen.fit_score} ({fitBand(chosen.fit_score).label}) · {chosen.minutes_committed} min together so far</span>} />
          {sp.error && <Notice tone="bad">{errors[sp.error] ?? "Something was missing."}</Notice>}
          <form action={saveMeeting} className="space-y-4">
            <input type="hidden" name="lead_id" value={chosen.id} />

            <Step n={1} title="Rapport and frame" hint="Meet as equals, set the agenda, show you did your homework.">
              <Script>Thanks for making the time today. I&apos;d like to walk through a short process: understand exactly what you&apos;re aiming for, then see whether we can help you get there. I had a look at your profile beforehand and have a couple of questions.</Script>
              <Field label="What you noticed / common ground"><textarea name="rapport" className="input" /></Field>
            </Step>

            <Step n={2} title="Discovery: fill all three baskets" hint="Don't rush to the solution. Ask until each basket is full.">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="1. Current reality" hint="Where are they now? What's frustrating?"><textarea name="current_reality" className="input" /></Field>
                <Field label="2. Desired reality" hint="What would they celebrate a year from now?"><textarea name="desired_reality" className="input" /></Field>
                <Field label="3. Obstacles and criteria" hint="What's in the way? Any constraints?"><textarea name="obstacles" className="input" /></Field>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="What have they already tried that didn't work?"><textarea name="tried_before" className="input" /></Field>
                <Field label="Have they formed an opinion on what will get them there?"><textarea name="formed_opinion" className="input" /></Field>
              </div>
            </Step>

            <Step n={3} title="Gear shift, then insight" hint="Ask permission first. Then share what you see, not what you sell.">
              <Script>I think I understand where you are and where you want to get to. Would it be OK if I shared a few insights?</Script>
              <Field label="Insight" hint="Data, research, or a summary of their barriers"><textarea name="insight" className="input" /></Field>
            </Step>

            <Step n={4} title="Method" hint="Show you have a framework that produces predictable results.">
              <Field label="Your method (3 steps, 5 steps, 4 pillars…)"><textarea name="method" className="input" /></Field>
            </Step>

            <Step n={5} title="Solution: anchor high, then options" hint={`Present the packaged offer${o ? ` (${o.name})` : ""}. Start with the top package, then the ones that fit.`}>
              {!pkgs.length ? (
                <p className="text-sm text-[var(--muted)]">No packages yet. <Link href="/app/offer?tab=packages" className="underline">Add them</Link>.</p>
              ) : (
                <div className="grid gap-2 md:grid-cols-2">
                  {pkgs.map((p) => (
                    <label key={p.id} className="flex cursor-pointer gap-3 rounded-lg border border-[var(--line)] p-3 has-[:checked]:border-indigo-400 has-[:checked]:bg-indigo-50/50">
                      <input type="radio" name="package_id" value={p.id} className="mt-1" />
                      <span className="text-sm">
                        <span className="font-semibold">{p.name}</span> · {money(p.price_cents)} {p.tier === "anchor" && <Badge tone="accent">Present first</Badge>}
                        <span className="block whitespace-pre-line text-xs text-[var(--muted)]">{p.includes}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </Step>

            <Step n={6} title="Invite every objection" hint="Open them up, don't shut them down. Each one is data on how people buy.">
              <Script>How does that land for you? Is there anything about it that&apos;s less than perfect?</Script>
              {objs.length > 0 && (
                <div className="grid gap-2 md:grid-cols-2">
                  {objs.map((x) => (
                    <label key={x.id} className="flex items-start gap-2 text-sm">
                      <input type="checkbox" name="objection_ids" value={x.id} className="mt-1" />
                      <span>{x.text}{x.response && <span className="block text-xs text-[var(--muted)]">Answer: {x.response}</span>}</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-[1fr_12rem]">
                <Field label="A new objection"><input name="new_objection" className="input" /></Field>
                <Field label="Type">
                  <select name="new_objection_category" className="input">
                    {OBJECTION_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </Field>
              </div>
            </Step>

            <Step n={7} title="Discuss and complete" hint="Every meeting ends one of three ways.">
              <div className="grid gap-2 md:grid-cols-3">
                {[
                  ["sale", "They bought", "Take payment; the lead becomes a sale"],
                  ["follow_up", "Follow-up booked", "Set the date below"],
                  ["no", "Not now", "Note why, so you learn how people buy"],
                ].map(([v, t, h]) => (
                  <label key={v} className="flex cursor-pointer gap-2 rounded-lg border border-[var(--line)] p-3 text-sm has-[:checked]:border-indigo-400 has-[:checked]:bg-indigo-50/50">
                    <input type="radio" name="outcome" value={v} required className="mt-1" />
                    <span><span className="font-semibold">{t}</span><span className="block text-xs text-[var(--muted)]">{h}</span></span>
                  </label>
                ))}
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Follow-up date"><input name="follow_up_at" type="date" className="input" /></Field>
                <Field label="Meeting length (min)"><input name="minutes" type="number" min={0} max={600} defaultValue={45} className="input" /></Field>
                <Field label="Note"><input name="outcome_note" className="input" placeholder="Why they did or didn't buy" /></Field>
              </div>
            </Step>

            <div className="flex justify-end"><button className="btn btn-primary">Complete meeting</button></div>
          </form>
        </>
      )}

      {tab === "history" && (
        <>
          <PageHeader title="Meeting history" subtitle={`${history.length} of ${ws.meetings_goal} reps. Every meeting teaches you more about how people buy.`} />
          {!history.length ? (
            <Empty title="No meetings yet" />
          ) : (
            <Card>
              <ul className="divide-y divide-[var(--line)]">
                {history.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span><Link href={`/app/leads/${m.lead_id}`} className="font-medium hover:underline">{m.lead_name}</Link> <span className="text-[var(--muted)]">· {fmtDate(m.held_at)}{m.outcome_note ? ` · ${m.outcome_note}` : ""}</span></span>
                    <Badge tone={m.outcome === "sale" ? "good" : m.outcome === "no" ? "bad" : "warn"}>{m.outcome === "sale" ? "Sale" : m.outcome === "no" ? "Not now" : "Follow-up"}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
