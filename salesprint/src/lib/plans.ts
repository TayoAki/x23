// Plans and billing configuration. Stripe is optional: without keys the app runs on the free plan
// and the billing page says so.
export const FREE_FORM_LIMIT = 2;
export const FREE_LEAD_SOFT_LIMIT = 100;

export const PLANS = [
  { key: "free", name: "Free", price: "$0", features: ["2 lead forms", "Full pipeline and meeting runner", "Up to 100 leads"] },
  { key: "pro", name: "Pro", price: "$29/mo", features: ["Unlimited lead forms", "Unlimited leads", "CSV export and priority support"] },
] as const;

export const isPro = (ws: { plan: string }) => ws.plan === "pro";

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);
}

export function appUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}
