import { requireUser } from "@/lib/auth";
import { metrics } from "@/lib/data";
import { BELIEFS, TARGETS } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Card, PageHeader, Field, Notice, Progress, Badge } from "@/components/ui";
import { saveMindset } from "../actions";

export default async function MindsetPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["beliefs", "reps", "goal"]);
  const beliefs = JSON.parse(ws.beliefs || "{}") as Record<string, boolean>;
  const m = metrics(ws.id);
  const hidden = (
    <>
      <input type="hidden" name="tab" value={tab} />
      <input type="hidden" name="goal_12m" value={ws.goal_12m ?? ""} />
      <input type="hidden" name="weekly_time_goal" value={ws.weekly_time_goal} />
      <input type="hidden" name="meetings_goal" value={ws.meetings_goal} />
    </>
  );

  return (
    <Screen coach="mindset" active={tab} tabs={tabsFor("/app/mindset", [["beliefs", "Beliefs"], ["reps", "Reps"], ["goal", "12-month goal"]])}>
      {sp.saved && <Notice>Saved.</Notice>}
      {tab === "beliefs" && (
        <>
          <PageHeader title="Limiting beliefs" subtitle="Left alone, these make sales efforts last weeks instead of years. Tick each one once you've worked through the reframe." />
          <form action={saveMindset} className="space-y-3">
            {hidden}
            {BELIEFS.map((b) => (
              <label key={b.key} className="flex cursor-pointer gap-4 rounded-xl border border-[var(--line)] bg-white p-4 has-[:checked]:border-emerald-300 has-[:checked]:bg-emerald-50/40">
                <input type="checkbox" name={b.key} defaultChecked={Boolean(beliefs[b.key])} className="mt-1" />
                <span>
                  <span className="block text-sm text-[var(--muted)] line-through decoration-slate-300">&ldquo;{b.belief}&rdquo;</span>
                  <span className="mt-1 block font-medium">{b.reframe}</span>
                </span>
              </label>
            ))}
            <button className="btn btn-primary">Save</button>
          </form>
        </>
      )}

      {tab === "reps" && (
        <>
          <PageHeader title="Do the reps" subtitle={`Expect to feel good about selling after ${TARGETS.meetingsMin}–${TARGETS.meetingsMax} meetings, not before. Every meeting you run in the app counts.`} />
          <Card className="mb-4">
            <div className="flex items-end justify-between"><div><div className="text-xs text-[var(--muted)]">Meetings run</div><div className="text-3xl font-semibold">{m.meetingsDone}</div></div><Badge tone={m.meetingsDone >= TARGETS.meetingsMin ? "good" : "warn"}>{m.meetingsDone >= TARGETS.meetingsMin ? "Past the first 30" : `${TARGETS.meetingsMin - m.meetingsDone} to your first 30`}</Badge></div>
            <div className="mt-3"><Progress value={m.meetingsDone} max={ws.meetings_goal} /></div>
          </Card>
          <Card title="Your goals" className="max-w-xl">
            <form action={saveMindset} className="space-y-3">
              <input type="hidden" name="tab" value="reps" />
              <input type="hidden" name="goal_12m" value={ws.goal_12m ?? ""} />
              {BELIEFS.map((b) => beliefs[b.key] && <input key={b.key} type="hidden" name={b.key} value="on" />)}
              <Field label="Meetings goal" hint="Reps before you hand selling to someone else"><input name="meetings_goal" type="number" min={1} defaultValue={ws.meetings_goal} className="input" /></Field>
              <Field label="Time commitments per week" hint="New appointments, events or groups. Ten more a week changes everything."><input name="weekly_time_goal" type="number" min={1} defaultValue={ws.weekly_time_goal} className="input" /></Field>
              <button className="btn btn-primary">Save goals</button>
            </form>
          </Card>
        </>
      )}

      {tab === "goal" && (
        <>
          <PageHeader title="Replace doubt with ambition" subtitle="What do you want to be celebrating 12 months from now? Make it bigger and clearer than your doubts." />
          <Card className="max-w-2xl">
            <form action={saveMindset} className="space-y-3">
              <input type="hidden" name="tab" value="goal" />
              <input type="hidden" name="weekly_time_goal" value={ws.weekly_time_goal} />
              <input type="hidden" name="meetings_goal" value={ws.meetings_goal} />
              {BELIEFS.map((b) => beliefs[b.key] && <input key={b.key} type="hidden" name={b.key} value="on" />)}
              <Field label="In 12 months, I'm celebrating…"><textarea name="goal_12m" defaultValue={ws.goal_12m ?? ""} className="input" rows={4} /></Field>
              <button className="btn btn-primary">Save goal</button>
            </form>
          </Card>
        </>
      )}
    </Screen>
  );
}
