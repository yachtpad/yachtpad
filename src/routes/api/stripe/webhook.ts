import { createFileRoute } from "@tanstack/react-router";
import type Stripe from "stripe";
import { getSql } from "@/lib/db";
import { LIVE_STATUSES, planForPrice, stripe } from "@/lib/pay-api";
import { isBillingInterval, isPlanId } from "@/lib/plans";

/**
 * Stripe webhook. Register https://getyachtpad.com/api/stripe/webhook in Stripe (live mode)
 * for: checkout.session.completed, customer.subscription.updated,
 * customer.subscription.deleted, invoice.paid, invoice.payment_failed.
 * The signing secret (whsec_…) lives only in the Vercel env var STRIPE_WEBHOOK_SECRET.
 */
export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: ({ request }) => receive(request),
    },
  },
});

function text(status: number, body: string) {
  return new Response(body, { status, headers: { "content-type": "text/plain" } });
}

async function receive(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET is not set");
    return text(500, "Webhook is not configured: STRIPE_WEBHOOK_SECRET is missing.");
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return text(400, "Missing Stripe-Signature header.");

  // The signature covers the exact bytes Stripe sent, so read the raw body.
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(body, signature, secret);
  } catch {
    return text(400, "Bad signature.");
  }

  const sql = await getSql();
  const seen = await sql<{ id: string }>`select id from stripe_events where id = ${event.id}`;
  if (seen[0]) return text(200, "Already processed.");

  try {
    await handle(event);
  } catch (caught) {
    // 500 makes Stripe retry; nothing was recorded, and every write below is an idempotent upsert.
    console.error("[stripe-webhook] failed", event.type, event.id, caught);
    return text(500, "Handler failed.");
  }
  await sql`insert into stripe_events (id, type) values (${event.id}, ${event.type}) on conflict (id) do nothing`;
  return text(200, "ok");
}

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
      return checkoutCompleted(event.data.object, event.created);
    case "customer.subscription.updated":
      return subscriptionChanged(event.data.object, event.created);
    case "customer.subscription.deleted":
      return subscriptionDeleted(event.data.object, event.created);
    case "invoice.paid":
      return invoiceStatus(event.data.object, "active", event.created);
    case "invoice.payment_failed":
      return invoiceStatus(event.data.object, "past_due", event.created);
    default:
      return; // Not an event this app uses.
  }
}

function idOf(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : (value?.id ?? null);
}

function toDate(seconds: number | null | undefined) {
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
}

/** Plan, interval, quantity, and period end from a subscription (old and new API shapes). */
function readSubscription(sub: Stripe.Subscription) {
  const item = sub.items.data[0];
  const fromPrice = planForPrice(item?.price?.id);
  const meta = sub.metadata ?? {};
  const plan = fromPrice?.plan ?? (isPlanId(meta.tier) && meta.tier !== "personal" ? meta.tier : null);
  const interval = fromPrice?.interval ?? (isBillingInterval(meta.interval) ? meta.interval : null);
  const loose = sub as unknown as { current_period_end?: number };
  const itemLoose = item as unknown as { current_period_end?: number } | undefined;
  const periodEnd = itemLoose?.current_period_end ?? loose.current_period_end ?? null;
  return { item, plan, interval, quantity: item?.quantity ?? null, periodEnd: toDate(periodEnd) };
}

async function savePlan(userId: string, plan: string) {
  const sql = await getSql();
  await sql`
    insert into account_plans (user_id, plan) values (${userId}, ${plan})
    on conflict (user_id) do update set plan = excluded.plan
  `;
}

async function checkoutCompleted(session: Stripe.Checkout.Session, created: number) {
  if (session.mode !== "subscription") return;
  const userId = session.client_reference_id ?? session.metadata?.userId ?? null;
  const customerId = idOf(session.customer);
  const subscriptionId = idOf(session.subscription);
  if (!userId || !customerId || !subscriptionId) return;

  const sub = await stripe().subscriptions.retrieve(subscriptionId);
  const read = readSubscription(sub);
  const metaTier = session.metadata?.tier;
  const metaInterval = session.metadata?.interval;
  const plan = read.plan ?? (metaTier === "professional" || metaTier === "brokerage" ? metaTier : null);
  const interval = read.interval ?? (isBillingInterval(metaInterval) ? metaInterval : null);

  const sql = await getSql();
  const users = await sql<{ id: string }>`select id from "user" where id = ${userId}`;
  if (!users[0]) return; // Account deleted since checkout started.

  // One subscription per account. If an older one is still live (two Checkout tabs, or a checkout
  // from before this fix), end it now; prorate credits its unused time to that customer's balance.
  const before = await sql<{ stripe_subscription_id: string | null }>`
    select stripe_subscription_id from billing_subscriptions where user_id = ${userId}
  `;
  const older = before[0]?.stripe_subscription_id;
  if (older && older !== subscriptionId) {
    const old = await stripe().subscriptions.retrieve(older);
    if (LIVE_STATUSES.includes(old.status)) {
      console.warn("[stripe-webhook] replacing a second live subscription", userId, older, "->", subscriptionId);
      await stripe().subscriptions.cancel(older, { prorate: true });
    }
  }
  await sql`
    insert into billing_subscriptions
      (user_id, stripe_customer_id, stripe_subscription_id, stripe_item_id, plan, billing_interval,
       status, quantity, cancel_at_period_end, current_period_end, last_event_at, updated_at)
    values
      (${userId}, ${customerId}, ${subscriptionId}, ${read.item?.id ?? null}, ${plan}, ${interval},
       ${sub.status}, ${read.quantity}, ${sub.cancel_at_period_end === true}, ${read.periodEnd}, ${created}, now())
    on conflict (user_id) do update set
      stripe_customer_id = excluded.stripe_customer_id,
      stripe_subscription_id = excluded.stripe_subscription_id,
      stripe_item_id = excluded.stripe_item_id,
      plan = excluded.plan,
      billing_interval = excluded.billing_interval,
      status = excluded.status,
      quantity = excluded.quantity,
      cancel_at_period_end = excluded.cancel_at_period_end,
      current_period_end = excluded.current_period_end,
      last_event_at = greatest(billing_subscriptions.last_event_at, excluded.last_event_at),
      updated_at = now()
  `;
  if (plan) await savePlan(userId, plan);
}

async function subscriptionChanged(sub: Stripe.Subscription, created: number) {
  const read = readSubscription(sub);
  const sql = await getSql();
  // Only the subscription we recorded, and only if this event is not older than the last one applied.
  const rows = await sql<{ user_id: string }>`
    update billing_subscriptions set
      status = ${sub.status},
      stripe_item_id = coalesce(${read.item?.id ?? null}, stripe_item_id),
      plan = coalesce(${read.plan}, plan),
      billing_interval = coalesce(${read.interval}, billing_interval),
      quantity = ${read.quantity},
      cancel_at_period_end = ${sub.cancel_at_period_end === true},
      current_period_end = ${read.periodEnd},
      last_event_at = ${created},
      updated_at = now()
    where stripe_subscription_id = ${sub.id} and last_event_at <= ${created}
    returning user_id
  `;
  // An in-place plan/interval switch changes the item's price, and planForPrice maps it back to the plan.
  // A declined switch (pending_update) leaves the old price on the item, so the old plan is kept.
  const userId = rows[0]?.user_id;
  if (userId && read.plan && (sub.status === "active" || sub.status === "trialing")) await savePlan(userId, read.plan);
}

async function subscriptionDeleted(sub: Stripe.Subscription, created: number) {
  const sql = await getSql();
  const rows = await sql<{ user_id: string }>`
    update billing_subscriptions set status = 'canceled', last_event_at = greatest(last_event_at, ${created}), updated_at = now()
    where stripe_subscription_id = ${sub.id}
    returning user_id
  `;
  // No row: the account was deleted (its billing row went with it), or this is a subscription we never
  // recorded. Nothing to update; the 200 stops Stripe retrying.
  const userId = rows[0]?.user_id;
  if (!userId) return;
  // A Professional on a Broker's desk stays Professional: the Broker pays for them.
  const covered = await sql<{ id: string }>`
    select desk_links.id from desk_links
    join account_plans on account_plans.user_id = desk_links.professional_id
    where desk_links.professional_id = ${userId} and desk_links.status = 'active' and account_plans.plan = 'professional'
    limit 1
  `;
  if (covered[0]) return;
  // Downgrade to Free. Boats are never deleted; Free just can't add more past one. A Broker's desk links end.
  await sql`delete from desk_links where brokerage_id = ${userId}`;
  await savePlan(userId, "personal");
}

/** Subscription id on an invoice (new API: parent.subscription_details; old API: subscription). */
function invoiceSubscription(invoice: Stripe.Invoice) {
  const loose = invoice as unknown as {
    subscription?: string | { id: string } | null;
    parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
  };
  return idOf(loose.parent?.subscription_details?.subscription ?? loose.subscription ?? null);
}

/**
 * invoice.paid unlocks the account; invoice.payment_failed locks it. Both are ignored when a newer event
 * was already applied (Stripe does not deliver in order), and a subscription that ended stays ended.
 * A failed FIRST payment leaves the status at 'incomplete' (still blocked); only a live subscription
 * moves to 'past_due'.
 */
async function invoiceStatus(invoice: Stripe.Invoice, status: "active" | "past_due", created: number) {
  const subscriptionId = invoiceSubscription(invoice);
  if (!subscriptionId) return;
  const sql = await getSql();
  if (status === "active") {
    const paidThrough = toDate(invoice.lines?.data?.[0]?.period?.end ?? null);
    await sql`
      update billing_subscriptions set status = 'active', paid_through = coalesce(${paidThrough}, paid_through),
        last_event_at = greatest(last_event_at, ${created}), updated_at = now()
      where stripe_subscription_id = ${subscriptionId} and status not in ('canceled', 'incomplete_expired') and last_event_at <= ${created}
    `;
    return;
  }
  await sql`
    update billing_subscriptions set status = 'past_due', last_event_at = greatest(last_event_at, ${created}), updated_at = now()
    where stripe_subscription_id = ${subscriptionId} and status in ('active', 'trialing', 'past_due') and last_event_at <= ${created}
  `;
}
