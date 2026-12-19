// Starts a Stripe Checkout subscription for the signed-in workspace. Stripe's REST API is called
// directly (no SDK). Without STRIPE_SECRET_KEY + STRIPE_PRICE_ID the route says billing is off.
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { appUrl, stripeConfigured } from "@/lib/plans";

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`, 303);
  const back = `${appUrl()}/app/settings?tab=billing`;
  if (!stripeConfigured()) return NextResponse.redirect(`${back}&billing=unavailable`, 303);
  const ws = get<{ id: string; stripe_customer_id: string | null }>("SELECT id, stripe_customer_id FROM workspaces WHERE id = ?", user.workspace_id)!;

  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": process.env.STRIPE_PRICE_ID!,
    "line_items[0][quantity]": "1",
    success_url: `${back}&billing=success`,
    cancel_url: back,
    client_reference_id: ws.id,
    "metadata[workspace_id]": ws.id,
    "subscription_data[metadata][workspace_id]": ws.id,
    allow_promotion_codes: "true",
  });
  if (ws.stripe_customer_id) body.set("customer", ws.stripe_customer_id);
  else body.set("customer_email", user.email);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await res.json().catch(() => ({}))) as { url?: string };
  if (!res.ok || !json.url) return NextResponse.redirect(`${back}&billing=error`, 303);
  return NextResponse.redirect(json.url, 303);
}
