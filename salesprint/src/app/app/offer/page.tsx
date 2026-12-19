import { requireUser } from "@/lib/auth";
import { offer, packages, money, forms } from "@/lib/data";
import { Screen, tabsFor, pickTab } from "@/components/page";
import { Card, PageHeader, Field, Notice, Badge, Empty } from "@/components/ui";
import { updateOffer, updatePackage } from "../actions";
import Link from "next/link";

const TIER_HINT: Record<string, string> = {
  anchor: "Present first. A high anchor makes the real options feel reasonable.",
  gold: "Your main recommendation for most buyers.",
  silver: "A lighter version for tighter budgets.",
  bronze: "The entry point.",
};

export default async function OfferPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ws } = await requireUser();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["offer", "packages", "waitlist"]);
  const o = offer(ws.id);
  const pkgs = packages(ws.id);
  const waitlists = forms(ws.id).filter((f) => f.kind === "waitlist");

  return (
    <Screen coach="offer" active={tab} tabs={tabsFor("/app/offer", [["offer", "Offer"], ["packages", "Packages and anchor"], ["waitlist", "Pre-sell"]])}>
      {sp.saved && <Notice>Saved.</Notice>}
      {tab === "offer" && o && (
        <>
          <PageHeader title="Your offer" subtitle="You have a business when someone is ready to buy, not when you have something to sell. Describe the outcome, who it's for, and what you guarantee." />
          <Card className="max-w-3xl">
            <form action={updateOffer} className="space-y-4">
              <input type="hidden" name="offer_id" value={o.id} />
              <Field label="Offer name"><input name="name" defaultValue={o.name} className="input" /></Field>
              <Field label="The outcome, in one sentence" hint="What they'll be celebrating, not what you'll do"><textarea name="promise" defaultValue={o.promise ?? ""} className="input" /></Field>
              <Field label="Who it's for" hint="Their situation, and the constraints you can work with"><textarea name="audience" defaultValue={o.audience ?? ""} className="input" /></Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Guarantee: the risk of getting started" hint="e.g. refund after the first session"><textarea name="guarantee_start" defaultValue={o.guarantee_start ?? ""} className="input" /></Field>
                <Field label="Guarantee: the risk of failing" hint="e.g. we keep working until you hit the result"><textarea name="guarantee_outcome" defaultValue={o.guarantee_outcome ?? ""} className="input" /></Field>
              </div>
              <button className="btn btn-primary">Save offer</button>
            </form>
          </Card>
        </>
      )}

      {tab === "packages" && (
        <>
          <PageHeader title="Packages and price anchor" subtitle="Offer options, not buy-or-don't-buy. Sell packages (information, tools and service together), not blocks of your time." />
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            {pkgs.map((p) => (
              <Card key={p.id} title={<span className="flex items-center gap-2">{p.name} {p.tier === "anchor" && <Badge tone="accent">Anchor</Badge>}</span>} action={<span className="text-sm font-semibold">{money(p.price_cents)}</span>}>
                <p className="hint mb-3">{TIER_HINT[p.tier]}</p>
                <form action={updatePackage} className="space-y-3">
                  <input type="hidden" name="package_id" value={p.id} />
                  <Field label="Name"><input name="name" defaultValue={p.name} className="input" /></Field>
                  <Field label="Price ($)"><input name="price" type="number" min={0} defaultValue={p.price_cents / 100} className="input" /></Field>
                  <Field label="What's included (one per line)"><textarea name="includes" defaultValue={p.includes} className="input" rows={4} /></Field>
                  <button className="btn btn-secondary btn-sm">Save</button>
                </form>
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === "waitlist" && (
        <>
          <PageHeader title="Pre-sell it" subtitle="A thousand people on a waiting list is a business. Open a waiting list or a pre-order form before you build, and let what people sign up for decide what you build." />
          {!waitlists.length ? (
            <Empty title="No waiting list yet">
              <Link className="underline" href="/app/forms">Create a form</Link> of type &ldquo;Waiting list&rdquo; and share it.
            </Empty>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {waitlists.map((f) => (
                <Card key={f.id} title={f.title}>
                  <div className="text-3xl font-semibold">{f.leads}</div>
                  <div className="hint">people waiting</div>
                  <Link href={`/app/forms?tab=edit&id=${f.id}`} className="btn btn-secondary btn-sm mt-3">Edit form</Link>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
