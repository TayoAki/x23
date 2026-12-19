// Stripe webhook: verifies the Stripe-Signature header (HMAC-SHA256 over "t.payload") and keeps
// each workspace's plan in sync with its subscription.
import { NextResponse } from "next/server";
import { run } from "@/lib/db";
import { verifyStripeSignature } from "@/lib/stripe";

type StripeEvent = { type: string; data: { object: Record<string, unknown> } };

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "webhook not configured" }, { status: 503 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as StripeEvent;
  const o = event.data.object;
  const meta = (o.metadata ?? {}) as Record<string, string>;
  switch (event.type) {
    case "checkout.session.completed": {
      const ws = (o.client_reference_id as string) || meta.workspace_id;
      if (ws) run("UPDATE workspaces SET plan = 'pro', stripe_customer_id = COALESCE(?, stripe_customer_id) WHERE id = ?", (o.customer as string) ?? null, ws);
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const active = event.type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(String(o.status));
      const plan = active ? "pro" : "free";
      if (meta.workspace_id) run("UPDATE workspaces SET plan = ? WHERE id = ?", plan, meta.workspace_id);
      else if (o.customer) run("UPDATE workspaces SET plan = ? WHERE stripe_customer_id = ?", plan, String(o.customer));
      break;
    }
  }
  return NextResponse.json({ received: true });
}
