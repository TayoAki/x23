import Link from "next/link";
import { headers } from "next/headers";
import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { forms, form, questions, leads } from "@/lib/data";
import { FORM_KINDS, formKindLabel, fitBand } from "@/lib/framework";
import { FREE_FORM_LIMIT, isPro } from "@/lib/plans";
import { Screen, pickTab } from "@/components/page";
import { Badge, Card, PageHeader, Empty, Field, Notice, ago } from "@/components/ui";
import { createForm, updateForm, saveQuestion, deleteQuestion, deleteForm } from "../actions";

export default async function FormsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["forms", "edit", "submissions"]);
  const list = forms(ws.id);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const editing = sp.id ? form(ws.id, sp.id) : list[0];
  const qs = editing ? questions(editing.id) : [];
  const subs = leads(ws.id).filter((l) => l.form_id);

  return (
    <Screen
      coach="forms"
      active={tab}
      tabs={[
        { key: "forms", label: `Forms (${list.length})`, href: "/app/forms?tab=forms" },
        { key: "edit", label: "Edit form", href: `/app/forms?tab=edit${editing ? `&id=${editing.id}` : ""}` },
        { key: "submissions", label: `Submissions (${subs.length})`, href: "/app/forms?tab=submissions" },
      ]}
    >
      {tab === "forms" && (
        <>
          <PageHeader title="Lead forms" subtitle="The lead form is where attention becomes a warm lead. Every form asks three segmentation questions so you know who to spend sales time on." />
          {sp.error === "limit" && <Notice tone="warn">The free plan includes {FREE_FORM_LIMIT} forms. <Link href="/app/settings?tab=billing" className="underline">Upgrade to Pro</Link> for unlimited forms.</Notice>}
          <div className="grid gap-4 md:grid-cols-3">
            {list.map((f) => (
              <div key={f.id} className="flex flex-col rounded-xl border border-[var(--line)] bg-white p-4">
                <div className="mb-3 grid h-20 place-items-center rounded-lg bg-[linear-gradient(135deg,#eef2ff,#f8fafc)] text-xs font-medium text-indigo-700">{formKindLabel(f.kind)}</div>
                <div className="font-semibold">{f.title}</div>
                <div className="mt-1 text-xs text-[var(--muted)]">{f.leads} lead{f.leads === 1 ? "" : "s"} · {f.active ? "Live" : "Paused"}</div>
                <div className="mt-3 flex gap-2">
                  <Link href={`/app/forms?tab=edit&id=${f.id}`} className="btn btn-secondary btn-sm">Edit</Link>
                  <a href={`/f/${f.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">Open <ExternalLink size={12} /></a>
                </div>
              </div>
            ))}
          </div>
          <Card title="New form" className="mt-6 max-w-2xl">
            <form action={createForm} className="grid gap-3 md:grid-cols-[12rem_1fr_auto] md:items-end">
              <Field label="Type">
                <select name="kind" className="input">{FORM_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select>
              </Field>
              <Field label="Title"><input name="title" className="input" placeholder="Is your business ready to scale?" /></Field>
              <button className="btn btn-primary">Create</button>
            </form>
            <p className="hint mt-2">{isPro(ws) ? "Pro: unlimited forms." : `Free plan: ${list.length} of ${FREE_FORM_LIMIT} forms used.`}</p>
          </Card>
        </>
      )}

      {tab === "edit" && !editing && <Empty title="No form to edit">Create one on the Forms tab.</Empty>}
      {tab === "edit" && editing && (
        <>
          <PageHeader title={editing.title} subtitle={<span>Public link: <a className="font-mono text-indigo-700 underline" href={`/f/${editing.slug}`} target="_blank" rel="noreferrer">{origin}/f/{editing.slug}</a></span>} />
          {sp.saved && <Notice>Saved.</Notice>}
          {sp.error === "options" && <Notice tone="bad">A question needs at least two options.</Notice>}
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Settings">
              <form action={updateForm} className="space-y-3">
                <input type="hidden" name="form_id" value={editing.id} />
                <Field label="Title"><input name="title" defaultValue={editing.title} className="input" /></Field>
                <Field label="Intro" hint="One line on what they get: their result, a seat, early access, the offer"><textarea name="intro" defaultValue={editing.intro ?? ""} className="input" /></Field>
                <Field label="Type">
                  <select name="kind" defaultValue={editing.kind} className="input">{FORM_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select>
                </Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={Boolean(editing.active)} /> Accepting submissions</label>
                <button className="btn btn-primary">Save settings</button>
              </form>
              <form action={deleteForm} className="mt-6 border-t border-[var(--line)] pt-4">
                <input type="hidden" name="form_id" value={editing.id} />
                <button className="btn btn-danger btn-sm">Delete form</button> <span className="hint">Leads it collected are kept.</span>
              </form>
            </Card>
            <div className="space-y-4">
              {qs.map((q, i) => (
                <Card key={q.id} title={`Question ${i + 1}${q.key !== "custom" ? ` · ${q.key}` : ""}`}>
                  <form action={saveQuestion} className="space-y-3">
                    <input type="hidden" name="form_id" value={editing.id} />
                    <input type="hidden" name="question_id" value={q.id} />
                    <Field label="Question"><input name="label" defaultValue={q.label} className="input" /></Field>
                    <Field label="Options, one per line as: Label | score" hint="Scores add to a 20-point base. Negative scores mark people you shouldn't spend sales time on.">
                      <textarea name="options" defaultValue={q.options.map((o) => `${o.label} | ${o.score}`).join("\n")} className="input font-mono text-xs" rows={4} />
                    </Field>
                    <div className="flex gap-2"><button className="btn btn-secondary btn-sm">Save question</button></div>
                  </form>
                  <form action={deleteQuestion} className="mt-2">
                    <input type="hidden" name="form_id" value={editing.id} />
                    <input type="hidden" name="question_id" value={q.id} />
                    <button className="btn btn-ghost btn-sm">Remove</button>
                  </form>
                </Card>
              ))}
              <Card title="Add a question">
                <form action={saveQuestion} className="space-y-3">
                  <input type="hidden" name="form_id" value={editing.id} />
                  <Field label="Question"><input name="label" className="input" placeholder="When do you want this solved?" /></Field>
                  <Field label="Options (Label | score)"><textarea name="options" className="input font-mono text-xs" rows={3} placeholder={"This month | 20\nThis quarter | 10\nJust looking | 0"} /></Field>
                  <button className="btn btn-secondary btn-sm">Add question</button>
                </form>
              </Card>
            </div>
          </div>
        </>
      )}

      {tab === "submissions" && (
        <>
          <PageHeader title="Submissions" subtitle="Everyone who opted in through a form. Strong-fit people first: they're who you book." />
          {!subs.length ? (
            <Empty title="No submissions yet">Share a form link from your long-form content.</Empty>
          ) : (
            <Card>
              <ul className="divide-y divide-[var(--line)]">
                {subs.sort((a, b) => b.fit_score - a.fit_score).map((l) => {
                  const band = fitBand(l.fit_score);
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span><Link href={`/app/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link> <span className="text-[var(--muted)]">· {l.source} · {ago(l.created_at)}</span></span>
                      <Badge tone={band.tone === "hot" ? "hot" : band.tone === "warm" ? "warn" : "cold"}>{band.label} · {l.fit_score}</Badge>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

