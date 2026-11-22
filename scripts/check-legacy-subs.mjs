#!/usr/bin/env node
/**
 * READ-ONLY. Lists live Stripe subscriptions (active, trialing, past_due) whose price is NOT one of
 * the four current Price IDs, e.g. leftovers from the old $5/boat `price_data` checkout.
 * It only lists and retrieves; it never creates, updates, or cancels anything.
 *
 *   STRIPE_SECRET_KEY=sk_live_... \
 *   STRIPE_PRICE_PROFESSIONAL_MONTHLY=price_... STRIPE_PRICE_PROFESSIONAL_YEARLY=price_... \
 *   STRIPE_PRICE_BROKER_MONTHLY=price_... STRIPE_PRICE_BROKER_YEARLY=price_... \
 *   node scripts/check-legacy-subs.mjs
 *
 * A restricted key with read access to Subscriptions and Customers is enough (and safer).
 * Not imported by the app, so it is never part of the Vite bundle.
 */
import Stripe from "stripe";

const PRICE_VARS = [
  "STRIPE_PRICE_PROFESSIONAL_MONTHLY",
  "STRIPE_PRICE_PROFESSIONAL_YEARLY",
  "STRIPE_PRICE_BROKER_MONTHLY",
  "STRIPE_PRICE_BROKER_YEARLY",
];

const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error("Set STRIPE_SECRET_KEY (a restricted read-only key works).");
  process.exit(2);
}
const current = new Set(PRICE_VARS.map((name) => process.env[name]?.trim()).filter(Boolean));
const missing = PRICE_VARS.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.warn(`Warning: ${missing.join(", ")} not set, so subscriptions on those prices will be listed as legacy too.\n`);
}

const stripe = new Stripe(key);
const LIVE = ["active", "trialing", "past_due"];
const money = (price) =>
  price?.unit_amount != null
    ? `$${(price.unit_amount / 100).toFixed(2)} ${price.currency?.toUpperCase()}/${price.recurring?.interval ?? "?"}`
    : "custom";

let checked = 0;
const legacy = [];
for (const status of LIVE) {
  for await (const sub of stripe.subscriptions.list({ status, limit: 100, expand: ["data.customer"] })) {
    checked += 1;
    const items = sub.items.data;
    if (items.length > 0 && items.every((item) => current.has(item.price.id))) continue;
    const customer = typeof sub.customer === "string" ? null : sub.customer;
    legacy.push({
      subscription: sub.id,
      status: sub.status,
      email: customer && !customer.deleted ? (customer.email ?? "") : "",
      customer: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      prices: items.map((item) => `${item.price.id} ${money(item.price)} x${item.quantity ?? 1}`).join("; "),
      created: new Date(sub.created * 1000).toISOString(),
      userId: sub.metadata?.userId ?? "",
    });
  }
}

console.log(`Checked ${checked} live subscriptions (${LIVE.join(", ")}).`);
if (legacy.length === 0) {
  console.log("No legacy subscriptions: every live subscription uses one of the 4 current prices.");
} else {
  console.log(`${legacy.length} legacy subscription(s), not on a current price:`);
  console.table(legacy);
}
