import { requireUser } from "@/lib/auth";
import { objections } from "@/lib/data";
import { OBJECTION_CATEGORIES } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Badge, Card, PageHeader, Field, Notice, Empty, Progress } from "@/components/ui";
import { saveObjection, bumpObjection, deleteObjection } from "../actions";

const catLabel = (k: string) => OBJECTION_CATEGORIES.find((c) => c.key === k)?.label ?? k;

export default async function ObjectionsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["library", "ranking"]);
  const list = objections(ws.id);
  const top = Math.max(1, ...list.map((o) => o.count));
  const unanswered = list.filter((o) => !o.response && o.count > 0);

  return (
    <Screen coach="objections" active={tab} tabs={tabsFor("/app/objections", [["library", "Library"], ["ranking", "Your top 3–7"]])}>
      {sp.saved && <Notice>Saved.</Notice>}
      {tab === "library" && (
        <>
          <PageHeader title="Objections" subtitle="The same 3–7 objections come up again and again. Log each one when you hear it, and write your best answer once." />
          {unanswered.length > 0 && <Notice tone="warn">{unanswered.length} objection{unanswered.length === 1 ? " has" : "s have"} come up without a written answer yet.</Notice>}
          <div className="space-y-3">
            {list.map((o) => (
              <Card key={o.id}>
                <form action={saveObjection} className="grid gap-3 md:grid-cols-[1fr_10rem]">
                  <input type="hidden" name="objection_id" value={o.id} />
                  <Field label="Objection"><input name="text" defaultValue={o.text} className="input" /></Field>
                  <Field label="Type">
                    <select name="category" defaultValue={o.category} className="input">{OBJECTION_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
                  </Field>
                  <div className="md:col-span-2"><Field label="Best answer"><textarea name="response" defaultValue={o.response ?? ""} className="input" /></Field></div>
                  <div className="flex items-center gap-2 md:col-span-2">
                    <button className="btn btn-secondary btn-sm">Save</button>
                    <Badge>Heard {o.count}×</Badge>
                  </div>
                </form>
                <div className="mt-2 flex gap-2">
                  <form action={bumpObjection}><input type="hidden" name="objection_id" value={o.id} /><button className="btn btn-ghost btn-sm">+1 heard it again</button></form>
                  <form action={deleteObjection}><input type="hidden" name="objection_id" value={o.id} /><button className="btn btn-ghost btn-sm">Delete</button></form>
                </div>
              </Card>
            ))}
          </div>
          <Card title="Add an objection" className="mt-6 max-w-3xl">
            <form action={saveObjection} className="grid gap-3 md:grid-cols-[1fr_10rem]">
              <Field label="Objection"><input name="text" className="input" required placeholder="We don't have the budget this quarter" /></Field>
              <Field label="Type">
                <select name="category" className="input">{OBJECTION_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
              </Field>
              <div className="md:col-span-2"><Field label="Best answer" hint="Payment plans and guarantees answer most price and trust objections"><textarea name="response" className="input" /></Field></div>
              <div><button className="btn btn-primary">Add</button></div>
            </form>
          </Card>
        </>
      )}

      {tab === "ranking" && (
        <>
          <PageHeader title="Your recurring objections" subtitle="Ranked by how often you've heard them. Fix the top ones in the offer itself: a payment plan, a guarantee, a faster first result." />
          {!list.length ? (
            <Empty title="No objections logged yet" />
          ) : (
            <Card>
              <ol className="space-y-4">
                {list.slice(0, 7).map((o, i) => (
                  <li key={o.id}>
                    <div className="mb-1 flex justify-between gap-3 text-sm">
                      <span><span className="mr-2 text-[var(--muted)]">{i + 1}.</span><span className="font-medium">{o.text}</span> <Badge>{catLabel(o.category)}</Badge></span>
                      <span className="tabular-nums">{o.count}×</span>
                    </div>
                    <Progress value={o.count} max={top} tone={o.response ? "good" : "warn"} />
                    <div className="mt-1 text-xs text-[var(--muted)]">{o.response ? `Answer: ${o.response}` : "No answer written yet"}</div>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
