import { createServerFn } from "@tanstack/react-start";
import Stripe from "stripe";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { accountBill, isBillingInterval, isPlanId, PRICE_ENV, type BillingInterval, type PaidPlanId } from "@/lib/plans";

/** Stripe statuses that still count as a live subscription. */
export const LIVE_STATUSES = ["active", "trialing", "past_due"];

export function stripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Payments are not set up yet.");
  return new Stripe(key);
}

function priceId(plan: PaidPlanId, interval: BillingInterval) {
  const name = PRICE_ENV[plan][interval];
  const id = process.env[name]?.trim();
  if (!id) throw new Error(`Payments are not set up yet. ${name} is missing.`);
  return id;
}

/** Reverse of PRICE_ENV: which plan and interval a live Price ID belongs to. */
export function planForPrice(id: string | null | undefined): { plan: PaidPlanId; interval: BillingInterval } | null {
  if (!id) return null;
  for (const plan of ["professional", "brokerage"] as const) {
    for (const interval of ["monthly", "yearly"] as const) {
      if (process.env[PRICE_ENV[plan][interval]]?.trim() === id) return { plan, interval };
    }
  }
  return null;
}

function origin() {
  return process.env.BETTER_AUTH_URL?.trim() || "https://getyachtpad.com";
}

function intervalInput(input: { interval?: BillingInterval } | undefined) {
  const interval = input?.interval ?? "monthly";
  if (!isBillingInterval(interval)) throw new Error("Choose monthly or yearly.");
  return { interval };
}

async function billFor(userId: string, interval: BillingInterval) {
  const sql = await getSql();
  const plans = await sql<{ plan: string }>`select plan from account_plans where user_id = ${userId}`;
  const plan = isPlanId(plans[0]?.plan) ? plans[0].plan : null;
  // Free never goes to Stripe; the plan is set in-app by setPlan.
  if (!plan || plan === "personal") return { plan, interval, amount: 0, paidBoats: 0, detail: "" };

  if (plan === "professional") {
    // While linked to a Broker desk, the Broker pays for these boats.
    const desk = await sql<{ id: string }>`
      select id from desk_links where professional_id = ${userId} and status = 'active' limit 1
    `;
    if (desk[0]) return { plan, interval, amount: 0, paidBoats: 0, detail: "Covered by your linked Broker." };
  }

  const own = await sql<{ id: string }>`select id from boats where user_id = ${userId}`;
  let linked = 0;
  if (plan === "brokerage") {
    const links = await sql<{ professional_id: string }>`
      select professional_id from desk_links where brokerage_id = ${userId} and status = 'active'
    `;
    for (const link of links) {
      const rows = await sql<{ id: string }>`select id from boats where user_id = ${link.professional_id}`;
      linked += rows.length;
    }
  }
  const bill = accountBill(plan, own.length, linked, interval);
  // Professional is one flat seat. Broker pays per boat: its own plus linked professionals'.
  const paidBoats = plan === "brokerage" ? own.length + linked : 1;
  return { plan, interval, amount: bill.amount, paidBoats, detail: bill.detail };
}

export const getBill = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(intervalInput)
  .handler(async ({ context, data }) => {
    const bill = await billFor(context.userId, data.interval);
    return { amount: bill.amount, detail: bill.detail };
  });

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(intervalInput)
  .handler(async ({ context, data }) => {
    const bill = await billFor(context.userId, data.interval);
    if (!bill.plan || bill.plan === "personal" || bill.amount <= 0 || bill.paidBoats <= 0) {
      throw new Error("Nothing to pay. Free accounts and linked professionals don't need a card.");
    }

    const sql = await getSql();
    const known = await sql<{ stripe_customer_id: string }>`
      select stripe_customer_id from billing_subscriptions where user_id = ${context.userId}
    `;
    const meta = { userId: context.userId, tier: bill.plan, interval: bill.interval };

    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      ...(known[0] ? { customer: known[0].stripe_customer_id } : {}),
      subscription_data: { metadata: meta },
      line_items: [{ price: priceId(bill.plan, bill.interval), quantity: bill.paidBoats }],
      success_url: `${origin()}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin()}/`,
      client_reference_id: context.userId,
      metadata: {
        userId: context.userId,
        paidBoats: String(bill.paidBoats),
        tier: bill.plan,
        interval: bill.interval,
      },
    });

    if (!session.url) throw new Error("Stripe did not return a checkout link.");
    return { url: session.url };
  });

/**
 * Keep a Broker's live subscription quantity equal to its billed boats
 * (own + linked professionals'). Call after boats or desk links change.
 * Never throws into the caller: billing sync must not block saving a boat.
 */
export async function syncSubscriptionQuantity(userId: string) {
  try {
    const sql = await getSql();
    const rows = await sql<{
      stripe_subscription_id: string | null;
      stripe_item_id: string | null;
      billing_interval: string | null;
      quantity: number | null;
      status: string;
    }>`
      select stripe_subscription_id, stripe_item_id, billing_interval, quantity, status
      from billing_subscriptions where user_id = ${userId}
    `;
    const row = rows[0];
    if (!row?.stripe_subscription_id || !row.stripe_item_id || !LIVE_STATUSES.includes(row.status)) return;
    if (!isBillingInterval(row.billing_interval)) return;
    const bill = await billFor(userId, row.billing_interval);
    if (bill.plan !== "brokerage" || bill.paidBoats < 1 || bill.paidBoats === row.quantity) return;
    await stripe().subscriptions.update(row.stripe_subscription_id, {
      items: [{ id: row.stripe_item_id, quantity: bill.paidBoats }],
      proration_behavior: "create_prorations",
    });
    await sql`update billing_subscriptions set quantity = ${bill.paidBoats}, updated_at = now() where user_id = ${userId}`;
  } catch (caught) {
    console.error("[billing] quantity sync failed", userId, caught);
  }
}

/** Sync the boat owner and any Broker whose desk includes them. */
export async function syncBoatBilling(userId: string) {
  await syncSubscriptionQuantity(userId);
  try {
    const sql = await getSql();
    const brokers = await sql<{ brokerage_id: string }>`
      select brokerage_id from desk_links where professional_id = ${userId} and status = 'active'
    `;
    for (const broker of brokers) await syncSubscriptionQuantity(broker.brokerage_id);
  } catch (caught) {
    console.error("[billing] desk sync failed", userId, caught);
  }
}
