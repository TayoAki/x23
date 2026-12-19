import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { PLANS, isPro, stripeConfigured, FREE_FORM_LIMIT, FREE_LEAD_SOFT_LIMIT } from "@/lib/plans";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Card, PageHeader, Field, Notice, Badge } from "@/components/ui";
import { saveWorkspace } from "../actions";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { user, ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["workspace", "billing", "data"]);
  const counts = get<{ leads: number; forms: number }>("SELECT (SELECT COUNT(*) FROM leads WHERE workspace_id = ?) leads, (SELECT COUNT(*) FROM forms WHERE workspace_id = ?) forms", ws.id, ws.id)!;

  return (
    <Screen coach="settings" active={tab} tabs={tabsFor("/app/settings", [["workspace", "Workspace"], ["billing", "Plan and billing"], ["data", "Your data"]])}>
      {sp.saved && <Notice>Saved.</Notice>}
      {sp.billing === "success" && <Notice>Thanks! Your plan will update as soon as the payment is confirmed.</Notice>}
      {sp.billing === "unavailable" && <Notice tone="warn">Billing isn&apos;t set up on this server yet.</Notice>}
      {sp.billing === "error" && <Notice tone="bad">Couldn&apos;t start checkout. Try again in a minute.</Notice>}

      {tab === "workspace" && (
        <>
          <PageHeader title="Workspace" />
          <Card className="max-w-xl">
            <form action={saveWorkspace} className="space-y-3">
              <Field label="Workspace name"><input name="workspace" defaultValue={ws.name} className="input" /></Field>
              <Field label="Your name"><input name="name" defaultValue={user.name} className="input" /></Field>
              <Field label="Email"><input value={user.email} disabled className="input bg-slate-50" /></Field>
              <button className="btn btn-primary">Save</button>
            </form>
          </Card>
        </>
      )}

      {tab === "billing" && (
        <>
          <PageHeader title="Plan and billing" subtitle={<>You&apos;re on <Badge tone="accent">{ws.plan}</Badge>. {counts.forms} of {isPro(ws) ? "unlimited" : FREE_FORM_LIMIT} forms, {counts.leads} leads{isPro(ws) ? "" : ` (free plan: up to ${FREE_LEAD_SOFT_LIMIT})`}.</>} />
          {!isPro(ws) && counts.leads > FREE_LEAD_SOFT_LIMIT && <Notice tone="warn">You&apos;re past the free plan&apos;s {FREE_LEAD_SOFT_LIMIT} leads. Nothing is blocked, but upgrade to keep growing.</Notice>}
          <div className="grid max-w-3xl gap-4 md:grid-cols-2">
            {PLANS.map((p) => (
              <Card key={p.key} title={<span className="flex items-center gap-2">{p.name} {ws.plan === p.key && <Badge tone="good">Current</Badge>}</span>} action={<span className="font-semibold">{p.price}</span>}>
                <ul className="mb-4 space-y-1 text-sm">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
                {p.key === "pro" && ws.plan !== "pro" && (
                  stripeConfigured() ? (
                    <form action="/api/billing/checkout" method="post"><button className="btn btn-primary w-full">Upgrade to Pro</button></form>
                  ) : (
                    <p className="hint">Billing turns on when the server has STRIPE_SECRET_KEY and STRIPE_PRICE_ID set.</p>
                  )
                )}
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === "data" && (
        <>
          <PageHeader title="Your data" subtitle="Leads are people who opted in to hear from you. Keep only what you need, and honor requests to be removed." />
          <Card className="max-w-xl">
            <p className="mb-3 text-sm">Download every lead with stage, fit score, time committed and form answers.</p>
            <a href="/api/export" className="btn btn-secondary">Export leads (CSV)</a>
          </Card>
        </>
      )}
    </Screen>
  );
}
