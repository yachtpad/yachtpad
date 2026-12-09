import { getSql } from "@/lib/db";
import { OPEN_ACCESS, isExemptEmail, paymentRequiredMessage, subscriptionBlock, type AccessView, type BlockReason, type SubscriptionFacts } from "@/lib/access";
import { BOAT_CAP, isPlanId } from "@/lib/plans";

type BillingRow = { status: string; last_event_at: string | number | null; stripe_customer_id: string; current_period_end: string | Date | null };


async function billingRow(userId: string) {
  const sql = await getSql();
  const rows = await sql<BillingRow>`
    select status, last_event_at, stripe_customer_id, current_period_end
    from billing_subscriptions where user_id = ${userId}
  `;
  return rows[0] ?? null;
}

function factsOf(row: BillingRow | null): SubscriptionFacts {
  return row ? { status: row.status, lastEventAt: Number(row.last_event_at ?? 0) } : null;
}

/**
 * The one place that decides whether an account may use the app. Reads only our own DB, which the
 * Stripe webhook keeps current (billing_subscriptions.status). Fails closed: a paid plan with no
 * paid, current subscription is blocked.
 */
export async function accessFor(userId: string): Promise<AccessView> {
  const sql = await getSql();
  const people = await sql<{ email: string }>`select email from "user" where id = ${userId}`;
  const email = people[0]?.email?.toLowerCase() ?? "";
  const plans = await sql<{ plan: string }>`select plan from account_plans where user_id = ${userId}`;
  const plan = isPlanId(plans[0]?.plan) ? plans[0].plan : null;
  const boats = await sql<{ id: string }>`select id from boats where user_id = ${userId}`;
  const own = await billingRow(userId);
  const base: AccessView = {
    ...OPEN_ACCESS,
    plan,
    status: own?.status ?? null,
    boatCount: boats.length,
    hasBillingAccount: own !== null,
  };

  // Comped and review accounts: the built-in list (BUILT_IN_EXEMPT_EMAILS) plus the PAYWALL_EXEMPT_EMAILS env var.
  if (isExemptEmail(email, process.env.PAYWALL_EXEMPT_EMAILS)) return base;
  // No plan chosen yet: the plan picker is all they can see, and it holds no boat data.
  if (!plan) return base;

  let reason: BlockReason | null = null;
  let brokerLinkId: string | null = null;

  if (plan === "personal") {
    // Free needs no subscription. Real Free accounts hold one boat; more than one means a lapsed paid plan fell back to Free.
    if (boats.length > BOAT_CAP.personal) reason = "over_cap";
  } else {
    // A Professional linked to a Broker is paid for by that Broker's subscription.
    const desk =
      plan === "professional"
        ? await sql<{ id: string; brokerage_id: string }>`
            select id, brokerage_id from desk_links where professional_id = ${userId} and status = 'active' limit 1
          `
        : [];
    if (desk[0]) {
      brokerLinkId = desk[0].id;
      reason = subscriptionBlock(factsOf(await billingRow(desk[0].brokerage_id)), Date.now()) ? "broker_lapsed" : null;
    } else {
      reason = subscriptionBlock(factsOf(own), Date.now());
    }
  }

  if (!reason) return base;
  return {
    ...base,
    blocked: true,
    reason,
    brokerLinkId,
    canFallBackToFree:
      plan !== "personal" &&
      boats.length <= BOAT_CAP.personal &&
      (reason === "no_subscription" || reason === "canceled" || reason === "incomplete_expired"),
  };
}

/** Throws the payment-required error unless the account may use the app. Call from every boat/data server function. */
export async function assertPaidAccess(userId: string) {
  const access = await accessFor(userId);
  if (access.blocked) throw new Error(paymentRequiredMessage());
}
