import { requireUser } from "@/lib/auth";
import { assets, metrics } from "@/lib/data";
import { TARGETS, TRUST_KINDS } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Badge, Card, PageHeader, Field, Notice, Empty, Progress } from "@/components/ui";
import { saveAsset, deleteAsset } from "../actions";

export default async function TrustPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["library", "add"]);
  const list = assets(ws.id);
  const m = metrics(ws.id);
  const byKind = TRUST_KINDS.map((k) => ({ k, minutes: list.filter((a) => a.kind === k).reduce((s, a) => s + a.minutes, 0) })).filter((x) => x.minutes);

  return (
    <Screen coach="trust" active={tab} tabs={tabsFor("/app/trust", [["library", "Library"], ["add", "Add content"]])}>
      {sp.saved && <Notice>Added.</Notice>}
      <PageHeader title="Trust library" subtitle={`People need roughly ${TARGETS.trustHoursMin}–${TARGETS.trustHoursMax} hours of positive time with you before they buy. It doesn't have to be live: videos, podcasts, posts and webinars all count.`} />
      <Card className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><div className="text-xs text-[var(--muted)]">Hours a prospect could spend with you</div><div className="text-3xl font-semibold">{m.trustHours}h</div></div>
          <Badge tone={m.trustHours >= TARGETS.trustHoursMin ? "good" : "warn"}>{m.trustHours >= TARGETS.trustHoursMax ? "Full range covered" : m.trustHours >= TARGETS.trustHoursMin ? "Minimum covered" : `${(TARGETS.trustHoursMin - m.trustHours).toFixed(1)}h to the minimum`}</Badge>
        </div>
        <div className="mt-3"><Progress value={m.trustHours} max={TARGETS.trustHoursMax} tone={m.trustHours >= TARGETS.trustHoursMin ? "good" : "warn"} /></div>
        {byKind.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{byKind.map((x) => <Badge key={x.k}>{x.k}: {Math.round(x.minutes)} min</Badge>)}</div>}
      </Card>

      {tab === "library" &&
        (!list.length ? (
          <Empty title="Nothing in the library yet">Add the videos, episodes and posts a new lead can go through.</Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {list.map((a) => (
              <div key={a.id} className="rounded-xl border border-[var(--line)] bg-white p-4">
                <div className="mb-3 grid h-20 place-items-center rounded-lg bg-[linear-gradient(135deg,#ecfdf5,#f8fafc)] text-xs font-medium uppercase tracking-wide text-emerald-700">{a.kind}</div>
                <div className="font-medium">{a.url ? <a href={a.url} target="_blank" rel="noreferrer" className="hover:underline">{a.title}</a> : a.title}</div>
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>{a.minutes} min</span>
                  <form action={deleteAsset}><input type="hidden" name="asset_id" value={a.id} /><button className="btn btn-ghost btn-sm">Remove</button></form>
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === "add" && (
        <Card className="max-w-2xl">
          <form action={saveAsset} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-[10rem_1fr]">
              <Field label="Type"><select name="kind" className="input">{TRUST_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select></Field>
              <Field label="Title"><input name="title" className="input" required /></Field>
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_10rem]">
              <Field label="Link"><input name="url" type="url" className="input" placeholder="https://" /></Field>
              <Field label="Minutes"><input name="minutes" type="number" min={1} defaultValue={20} className="input" /></Field>
            </div>
            <button className="btn btn-primary">Add to library</button>
          </form>
        </Card>
      )}
    </Screen>
  );
}
