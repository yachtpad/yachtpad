import { createServerFn } from "@tanstack/react-start";
import Stripe from "stripe";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { accountBill, BOAT_CAP, isBillingInterval, isPlanId, planTitle, PRICE_ENV, type BillingInterval, type PaidPlanId, type PlanId } from "@/lib/plans";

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

export type SubscriptionView = {
  plan: PaidPlanId | null;
  interval: BillingInterval | null;
  status: string;
  cancelAtPeriodEnd: boolean;
  periodEnd: string | null;
};

/** The recorded live subscription, from our DB only (no Stripe call). */
async function recordedSubscription(userId: string): Promise<SubscriptionView | null> {
  const sql = await getSql();
  const rows = await sql<{
    plan: string | null;
    billing_interval: string | null;
    status: string;
    cancel_at_period_end: boolean;
    current_period_end: string | Date | null;
  }>`
    select plan, billing_interval, status, cancel_at_period_end, current_period_end
    from billing_subscriptions where user_id = ${userId}
  `;
  const row = rows[0];
  if (!row || !LIVE_STATUSES.includes(row.status)) return null;
  return {
    plan: row.plan === "professional" || row.plan === "brokerage" ? row.plan : null,
    interval: isBillingInterval(row.billing_interval) ? row.billing_interval : null,
    status: row.status,
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
    periodEnd: row.current_period_end ? new Date(row.current_period_end).toISOString() : null,
  };
}

/** True when the account has a live subscription on record. setPlan uses it to refuse plan changes that skip Stripe. */
export async function hasLiveSubscription(userId: string) {
  return (await recordedSubscription(userId)) !== null;
}

export const getBill = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(intervalInput)
  .handler(async ({ context, data }) => {
    const bill = await billFor(context.userId, data.interval);
    return { amount: bill.amount, detail: bill.detail, subscription: await recordedSubscription(context.userId) };
  });

type Live = { userId: string; customerId: string; sub: Stripe.Subscription; item: Stripe.SubscriptionItem };

/**
 * The user's live subscription, read fresh from Stripe (the DB row only says which one to read).
 * Null when there is none, so the caller sends the user to Checkout.
 */
async function liveSubscription(userId: string): Promise<Live | null> {
  const sql = await getSql();
  const rows = await sql<{ stripe_customer_id: string; stripe_subscription_id: string | null }>`
    select stripe_customer_id, stripe_subscription_id from billing_subscriptions where user_id = ${userId}
  `;
  const row = rows[0];
  if (!row?.stripe_subscription_id) return null;
  const sub = await stripe().subscriptions.retrieve(row.stripe_subscription_id);
  const item = sub.items.data[0];
  if (!LIVE_STATUSES.includes(sub.status) || !item) return null;
  return { userId, customerId: row.stripe_customer_id, sub, item };
}

function periodEndOf(sub: Stripe.Subscription) {
  const item = sub.items.data[0] as unknown as { current_period_end?: number } | undefined;
  const seconds = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
}

export type ChangeResult =
  | { kind: "checkout"; url: string }
  | { kind: "updated"; plan: PaidPlanId; interval: BillingInterval }
  | { kind: "current" }
  | { kind: "saved"; plan: PlanId }
  | { kind: "canceled"; endsAt: string | null };

/** Turn off auto-renew. The plan keeps working until the end of the period it was paid for. */
async function scheduleCancel(live: Live): Promise<ChangeResult> {
  const sub = live.sub.cancel_at_period_end
    ? live.sub
    : await stripe().subscriptions.update(live.sub.id, { cancel_at_period_end: true });
  const sql = await getSql();
  await sql`update billing_subscriptions set cancel_at_period_end = true, updated_at = now() where user_id = ${live.userId}`;
  return { kind: "canceled", endsAt: periodEndOf(sub) };
}

/**
 * Move the existing subscription to a new price and quantity in place. Never opens a second subscription.
 * always_invoice bills (or credits) the difference right away; pending_if_incomplete keeps the old
 * price if that charge fails, so Stripe and the app never disagree about the plan.
 */
async function moveSubscription(live: Live, plan: PaidPlanId, interval: BillingInterval, paidBoats: number): Promise<ChangeResult> {
  const price = priceId(plan, interval);
  const quantity = Math.max(1, paidBoats);
  const client = stripe();
  if (live.sub.cancel_at_period_end) {
    await client.subscriptions.update(live.sub.id, { cancel_at_period_end: false });
  }
  const sql = await getSql();
  if (live.item.price.id === price && live.item.quantity === quantity) {
    await sql`update billing_subscriptions set cancel_at_period_end = false, updated_at = now() where user_id = ${live.userId}`;
    return { kind: "current" };
  }
  const updated = await client.subscriptions.update(
    live.sub.id,
    {
      items: [{ id: live.item.id, price, quantity }],
      proration_behavior: "always_invoice",
      payment_behavior: "pending_if_incomplete",
    },
    // Two clicks in the same minute send the request only once.
    { idempotencyKey: `switch:${live.sub.id}:${price}:${quantity}:${Math.floor(Date.now() / 60_000)}` },
  );
  if (updated.pending_update) {
    throw new Error("The card was declined, so your plan did not change. Update the card under Manage billing, then try again.");
  }
  // pending_if_incomplete can't carry metadata, so it is set separately. The webhook reads the price first anyway.
  await client.subscriptions.update(live.sub.id, { metadata: { userId: live.userId, tier: plan, interval } });
  await sql`
    update billing_subscriptions set
      plan = ${plan}, billing_interval = ${interval}, quantity = ${quantity},
      stripe_item_id = ${updated.items.data[0]?.id ?? live.item.id},
      cancel_at_period_end = false, updated_at = now()
    where user_id = ${live.userId}
  `;
  return { kind: "updated", plan, interval };
}

async function openCheckout(userId: string, plan: PaidPlanId, interval: BillingInterval, paidBoats: number): Promise<ChangeResult> {
  const sql = await getSql();
  const known = await sql<{ stripe_customer_id: string }>`
    select stripe_customer_id from billing_subscriptions where user_id = ${userId}
  `;
  const meta = { userId, tier: plan, interval };
  const price = priceId(plan, interval);
  const session = await stripe().checkout.sessions.create(
    {
      mode: "subscription",
      ...(known[0] ? { customer: known[0].stripe_customer_id } : {}),
      subscription_data: { metadata: meta },
      line_items: [{ price, quantity: paidBoats }],
      success_url: `${origin()}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin()}/`,
      client_reference_id: userId,
      metadata: { ...meta, paidBoats: String(paidBoats) },
    },
    // A double-click gets the same Checkout page back instead of a second one.
    { idempotencyKey: `checkout:${userId}:${price}:${paidBoats}:${Math.floor(Date.now() / 60_000)}` },
  );
  if (!session.url) throw new Error("Stripe did not return a checkout link.");
  return { kind: "checkout", url: session.url };
}

/**
 * Pay for the current plan at `interval`. With a live subscription this updates it in place
 * (new price and/or quantity); only accounts with no live subscription go to Checkout.
 */
export const startCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(intervalInput)
  .handler(async ({ context, data }): Promise<ChangeResult> => {
    const bill = await billFor(context.userId, data.interval);
    const live = await liveSubscription(context.userId);
    if (!bill.plan || bill.plan === "personal") {
      if (live) return scheduleCancel(live);
      throw new Error("Nothing to pay. Free accounts don't need a card.");
    }
    if (bill.plan === "professional" && bill.amount <= 0) {
      // Linked to a Broker, who now pays for these boats.
      if (live) return scheduleCancel(live);
      throw new Error("Nothing to pay. Your linked Broker covers your boats.");
    }
    if (live) return moveSubscription(live, bill.plan, bill.interval, bill.paidBoats);
    // A Broker with no boats yet still has to pay to open the app, so the minimum is one boat.
    return openCheckout(context.userId, bill.plan, bill.interval, Math.max(1, bill.paidBoats));
  });

async function writePlan(userId: string, plan: PlanId) {
  const sql = await getSql();
  await sql`
    insert into account_plans (user_id, plan) values (${userId}, ${plan})
    on conflict (user_id) do update set plan = excluded.plan
  `;
}

/**
 * Change account type. With a live subscription, a paid plan moves the subscription in place, and
 * Free turns off auto-renew: the paid plan lasts to the end of the paid period, then the webhook
 * moves the account to Free. Without one, this just saves the plan, as setPlan always did.
 */
export const changePlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { plan: string; interval?: BillingInterval }) => {
    if (!isPlanId(input?.plan)) throw new Error("Choose Free, Professional, or Broker.");
    if (input.interval !== undefined && !isBillingInterval(input.interval)) throw new Error("Choose monthly or yearly.");
    return { plan: input.plan, interval: input.interval };
  })
  .handler(async ({ context, data }): Promise<ChangeResult> => {
    const userId = context.userId;
    const sql = await getSql();
    const boats = await sql<{ id: string }>`select id from boats where user_id = ${userId}`;
    if (boats.length > BOAT_CAP[data.plan]) {
      throw new Error(`${planTitle(data.plan)} holds up to ${BOAT_CAP[data.plan]} boat${BOAT_CAP[data.plan] === 1 ? "" : "s"}. Delete the extras first.`);
    }
    const current = await sql<{ plan: string }>`select plan from account_plans where user_id = ${userId}`;
    const previous = isPlanId(current[0]?.plan) ? current[0].plan : null;
    const live = await liveSubscription(userId);

    if (data.plan === "personal") {
      if (live) return scheduleCancel(live);
      await sql`delete from desk_links where brokerage_id = ${userId}`;
      await writePlan(userId, "personal");
      return { kind: "saved", plan: "personal" };
    }

    if (!live) {
      if (data.plan !== "brokerage") await sql`delete from desk_links where brokerage_id = ${userId}`;
      await writePlan(userId, data.plan);
      return { kind: "saved", plan: data.plan };
    }

    // billFor reads the plan from account_plans, so save it first, and put it back if Stripe refuses.
    const recorded = planForPrice(live.item.price.id);
    const interval = data.interval ?? recorded?.interval ?? "monthly";
    await writePlan(userId, data.plan);
    let result: ChangeResult;
    try {
      const bill = await billFor(userId, interval);
      result =
        data.plan === "professional" && bill.amount <= 0
          ? await scheduleCancel(live)
          : await moveSubscription(live, data.plan, interval, bill.paidBoats);
    } catch (caught) {
      if (previous) await writePlan(userId, previous);
      throw caught;
    }
    if (data.plan !== "brokerage") await sql`delete from desk_links where brokerage_id = ${userId}`;
    return result;
  });

/**
 * Where a blocked user goes to fix a payment that did not go through: the open invoice's hosted page
 * (pay it, or change the card), or Stripe's billing page when no invoice is open. Never opens a second
 * subscription, so a pending first payment cannot turn into two charges.
 */
export const fixPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{ stripe_customer_id: string; stripe_subscription_id: string | null }>`
      select stripe_customer_id, stripe_subscription_id from billing_subscriptions where user_id = ${context.userId}
    `;
    const row = rows[0];
    if (!row) throw new Error("No payment on file yet. Use Pay with card.");
    if (row.stripe_subscription_id) {
      const sub = await stripe().subscriptions.retrieve(row.stripe_subscription_id, { expand: ["latest_invoice"] });
      const invoice = sub.latest_invoice;
      if (invoice && typeof invoice !== "string" && invoice.status === "open" && invoice.hosted_invoice_url) {
        return { url: invoice.hosted_invoice_url };
      }
    }
    const session = await stripe().billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: `${origin()}/` });
    return { url: session.url };
  });

/** Stripe's hosted billing page: card, invoices, and cancel. */
export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{ stripe_customer_id: string }>`
      select stripe_customer_id from billing_subscriptions where user_id = ${context.userId}
    `;
    if (!rows[0]) throw new Error("No billing account yet. Pay for a plan first.");
    const session = await stripe().billingPortal.sessions.create({ customer: rows[0].stripe_customer_id, return_url: `${origin()}/` });
    return { url: session.url };
  });

/**
 * Account deletion: end the account's Stripe subscription immediately, before its rows are removed
 * (the billing row goes with the user, so nothing could find the subscription afterwards).
 * prorate: false means no credit or refund for unused time; refund by hand in Stripe if wanted.
 * Never throws: a Stripe outage must not block someone deleting their account. Failures are logged
 * with the subscription id so they can be cancelled by hand.
 */
export async function cancelSubscriptionForDeletedAccount(userId: string) {
  let subscriptionId: string | null = null;
  try {
    const sql = await getSql();
    const rows = await sql<{ stripe_subscription_id: string | null; status: string }>`
      select stripe_subscription_id, status from billing_subscriptions where user_id = ${userId}
    `;
    subscriptionId = rows[0]?.stripe_subscription_id ?? null;
    if (!subscriptionId || rows[0]?.status === "canceled") return;
    await stripe().subscriptions.cancel(
      subscriptionId,
      { prorate: false, invoice_now: false },
      { idempotencyKey: `delete-account:${userId}:${subscriptionId}` },
    );
    console.info("[billing] canceled subscription for deleted account", userId, subscriptionId);
  } catch (caught) {
    const code = (caught as { code?: string } | null)?.code;
    if (code === "resource_missing") {
      console.info("[billing] deleted account had no live Stripe subscription", userId, subscriptionId);
    } else {
      console.error("[billing] could not cancel subscription for deleted account; cancel it in Stripe", userId, subscriptionId, caught);
    }
  }
}

/** A Professional just linked to a Broker owes $0, so stop their own subscription renewing. Never throws. */
export async function coverLinkedProfessional(userId: string) {
  try {
    const bill = await billFor(userId, "monthly");
    if (bill.plan !== "professional" || bill.amount > 0) return;
    const live = await liveSubscription(userId);
    if (live && !live.sub.cancel_at_period_end) await scheduleCancel(live);
  } catch (caught) {
    console.error("[billing] could not stop a linked professional's subscription", userId, caught);
  }
}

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
