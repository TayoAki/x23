import { requireUser } from "@/lib/auth";
import { content, forms, metrics } from "@/lib/data";
import { CONTENT_KINDS, TARGETS } from "@/lib/framework";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Badge, Card, PageHeader, Field, Notice, Empty, Progress, fmtDate } from "@/components/ui";
import { saveContent, setContentStatus, deleteContent } from "../actions";

const STATUS_TONE: Record<string, "neutral" | "warn" | "good"> = { idea: "neutral", scheduled: "warn", published: "good" };

export default async function ContentPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["calendar", "short", "long", "campaign"]);
  const items = content(ws.id);
  const fs = forms(ws.id);
  const m = metrics(ws.id);
  const kind = tab === "calendar" ? null : tab;
  const shown = kind ? items.filter((c) => c.kind === kind) : items;
  const back = `/app/content?tab=${tab}`;

  return (
    <Screen coach="content" active={tab} tabs={tabsFor("/app/content", [["calendar", "Calendar"], ["short", "Short form"], ["long", "Long form"], ["campaign", "Campaigns"]])}>
      {sp.saved && <Notice>Saved.</Notice>}
      <PageHeader
        title={tab === "calendar" ? "Content calendar" : CONTENT_KINDS.find((k) => k.key === tab)!.label}
        subtitle={
          tab === "short"
            ? "Post every day. Each post says who it's for, the outcome they want, and what you add that they don't have."
            : tab === "long"
              ? "6–60 minutes. Open with proof, teach your principles, explain your process, and end at a lead form."
              : tab === "campaign"
                ? "At least once a quarter: a special offer, an event or an intake."
                : `Short posts win attention, long form wins trust, the lead form captures the opt-in. People notice you around the ${TARGETS.exposures}th time they see you.`
        }
      />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card><div className="text-xs text-[var(--muted)]">Short posts, last 7 days</div><div className="text-2xl font-semibold">{m.shortDays}/7</div><div className="mt-2"><Progress value={m.shortDays} max={7} tone={m.shortDays >= 6 ? "good" : "warn"} /></div></Card>
        <Card><div className="text-xs text-[var(--muted)]">Long form, last 30 days</div><div className="text-2xl font-semibold">{m.longMonth}</div><div className="hint mt-1">Target: at least 1</div></Card>
        <Card><div className="text-xs text-[var(--muted)]">Campaigns around this quarter</div><div className="text-2xl font-semibold">{m.campaignQuarter}</div><div className="hint mt-1">Target: at least 1</div></Card>
      </div>

      {!shown.length ? (
        <Empty title="Nothing planned yet">Add your first piece below.</Empty>
      ) : (
        <Card>
          <ul className="divide-y divide-[var(--line)]">
            {shown.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">{c.title}</div>
                  <div className="text-xs text-[var(--muted)]">
                    {CONTENT_KINDS.find((k) => k.key === c.kind)?.label} · {c.planned_for ? fmtDate(c.planned_for) : "no date"}
                    {c.kind === "short" && (c.audience || c.outcome || c.value_add) ? ` · for ${c.audience || "?"} → ${c.outcome || "?"}` : ""}
                    {c.kind === "long" ? ` · ${[c.proof && "proof", c.principles && "principles", c.process && "process", c.form_id && "lead form"].filter(Boolean).join(", ") || "structure not filled in"}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge>
                  {c.status !== "published" && (
                    <form action={setContentStatus}>
                      <input type="hidden" name="content_id" value={c.id} />
                      <input type="hidden" name="status" value={c.status === "idea" ? "scheduled" : "published"} />
                      <input type="hidden" name="back" value={back} />
                      <button className="btn btn-secondary btn-sm">{c.status === "idea" ? "Schedule" : "Mark published"}</button>
                    </form>
                  )}
                  <form action={deleteContent}>
                    <input type="hidden" name="content_id" value={c.id} />
                    <input type="hidden" name="back" value={back} />
                    <button className="btn btn-ghost btn-sm" aria-label="Delete">✕</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={`Add ${kind ? CONTENT_KINDS.find((k) => k.key === kind)!.label.toLowerCase() : "content"}`} className="mt-6 max-w-3xl">
        <form action={saveContent} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[10rem_1fr_10rem]">
            <Field label="Type">
              <select name="kind" defaultValue={kind ?? "short"} className="input">{CONTENT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select>
            </Field>
            <Field label="Title"><input name="title" className="input" required /></Field>
            <Field label="Date"><input name="planned_for" type="date" className="input" /></Field>
          </div>
          {(kind === "short" || kind === null) && (
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Who it's for"><input name="audience" className="input" placeholder="Founders doing sales themselves" /></Field>
              <Field label="The outcome they want"><input name="outcome" className="input" placeholder="More warm leads" /></Field>
              <Field label="What you add that's new"><input name="value_add" className="input" placeholder="A 3-question form" /></Field>
            </div>
          )}
          {kind === "long" && (
            <>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="1. Proof" hint="Your story, a client result or research"><textarea name="proof" className="input" /></Field>
                <Field label="2. Principles" hint="Your pillars, steps or method"><textarea name="principles" className="input" /></Field>
                <Field label="3. Process" hint="How working with you goes"><textarea name="process" className="input" /></Field>
              </div>
              <Field label="Ends at lead form">
                <select name="form_id" className="input"><option value="">—</option>{fs.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}</select>
              </Field>
            </>
          )}
          <input type="hidden" name="status" value="idea" />
          <button className="btn btn-primary">Add</button>
        </form>
      </Card>
    </Screen>
  );
}
