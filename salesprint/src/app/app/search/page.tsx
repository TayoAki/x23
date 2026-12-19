import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { search } from "@/lib/data";
import { stageLabel } from "@/lib/framework";
import { Screen } from "@/components/page";
import { Card, PageHeader, Empty, Badge } from "@/components/ui";

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const q = ((await searchParams).q ?? "").trim();
  const r = q ? search(ws.id, q) : null;
  const total = r ? r.leads.length + r.content.length + r.objections.length + r.forms.length : 0;
  return (
    <Screen coach="dashboard">
      <PageHeader title="Search" subtitle="Leads, content, objections and forms." />
      <form className="mb-6 max-w-xl">
        <input name="q" defaultValue={q} autoFocus className="input" placeholder="Search by name, email, title…" aria-label="Search" />
      </form>
      {r && !total && <Empty title={`Nothing matches "${q}"`} />}
      {r && total > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {r.leads.length > 0 && (
            <Card title="Leads">
              <ul className="space-y-2 text-sm">{r.leads.map((l) => <li key={l.id} className="flex justify-between"><Link href={`/app/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link><Badge>{stageLabel(l.stage)}</Badge></li>)}</ul>
            </Card>
          )}
          {r.content.length > 0 && (
            <Card title="Content"><ul className="space-y-2 text-sm">{r.content.map((c) => <li key={c.id}><Link href={`/app/content?tab=${c.kind}`} className="hover:underline">{c.title}</Link></li>)}</ul></Card>
          )}
          {r.objections.length > 0 && (
            <Card title="Objections"><ul className="space-y-2 text-sm">{r.objections.map((o) => <li key={o.id}><Link href="/app/objections" className="hover:underline">{o.text}</Link></li>)}</ul></Card>
          )}
          {r.forms.length > 0 && (
            <Card title="Forms"><ul className="space-y-2 text-sm">{r.forms.map((f) => <li key={f.id}><Link href={`/app/forms?tab=edit&id=${f.id}`} className="hover:underline">{f.title}</Link></li>)}</ul></Card>
          )}
        </div>
      )}
    </Screen>
  );
}
