import type { PlanId } from "@/lib/plans";

/**
 * Paywall rules, shared by the server (which enforces them) and the client (which only explains them).
 *
 * Paid plans (Professional, Broker) need a Stripe subscription that is paid and current.
 * Free needs no subscription and holds one boat.
 */

/** Stripe subscription statuses that unlock a paid plan. Everything else is blocked. */
export const ENTITLED_STATUSES = ["active", "trialing"] as const;

/**
 * Days a past_due subscription keeps working after the failed payment (0 = none, a hard paywall).
 * Stripe keeps retrying the card for a while; raise this to give a card-update window.
 */
export const PAST_DUE_GRACE_DAYS = 0;

/**
 * Accounts that never lock under the paywall, whatever their plan or Stripe status (Tim, Dec 9, 2026).
 * Built in so it works on deploy with no Vercel env change. PAYWALL_EXEMPT_EMAILS adds more on top.
 */
export const BUILT_IN_EXEMPT_EMAILS = [
  "tsmallwoodporta@yahoo.com",
  "tim@foxyachtsales.com",
  "test@getyachtpad.com",
] as const;

function normalizeEmail(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase();
}

/** Built-in exemptions plus the comma-separated PAYWALL_EXEMPT_EMAILS env var, trimmed and lower-cased. */
export function exemptEmailSet(envValue: string | null | undefined): Set<string> {
  const fromEnv = (envValue ?? "").split(",").map(normalizeEmail).filter(Boolean);
  return new Set([...BUILT_IN_EXEMPT_EMAILS.map(normalizeEmail), ...fromEnv]);
}

/** True when this email is on the built-in list or in PAYWALL_EXEMPT_EMAILS. Matched case-insensitively, trimmed. */
export function isExemptEmail(email: string | null | undefined, envValue: string | null | undefined) {
  const normalized = normalizeEmail(email);
  return normalized.length > 0 && exemptEmailSet(envValue).has(normalized);
}

export type BlockReason =
  | "no_subscription" // Paid plan chosen, nothing paid yet
  | "incomplete" // First payment pending or failed
  | "incomplete_expired"
  | "past_due" // Renewal failed
  | "unpaid"
  | "canceled"
  | "paused"
  | "inactive" // Any status we do not recognise
  | "over_cap" // Free account holding more than one boat (a lapsed paid plan fell back to Free)
  | "broker_lapsed"; // Professional covered by a linked Broker whose subscription is not current

export type AccessView = {
  blocked: boolean;
  reason: BlockReason | null;
  plan: PlanId | null;
  /** Stripe subscription status on record, if any. */
  status: string | null;
  /** Number of boats on the account. A count only, never boat data. */
  boatCount: number;
  hasBillingAccount: boolean;
  /** True when "Switch to Free" is allowed from the pay screen (one boat or fewer, no live Stripe subscription). */
  canFallBackToFree: boolean;
  /** For a Professional covered by a Broker: the desk link, so they can leave it and pay for themselves. */
  brokerLinkId: string | null;
};

export const OPEN_ACCESS: AccessView = {
  blocked: false,
  reason: null,
  plan: null,
  status: null,
  boatCount: 0,
  hasBillingAccount: false,
  canFallBackToFree: false,
  brokerLinkId: null,
};

export const PAYMENT_REQUIRED = "PAYMENT_REQUIRED";

export function paymentRequiredMessage() {
  return `${PAYMENT_REQUIRED}: Your Yacht Pad subscription is not active. Pay to open your boats.`;
}

export function isPaymentRequiredError(error: unknown) {
  return error instanceof Error && error.message.includes(PAYMENT_REQUIRED);
}

export type SubscriptionFacts = { status: string; lastEventAt: number } | null;

/** Why a subscription does not unlock a paid plan, or null when it does. lastEventAt is Stripe event time in seconds. */
export function subscriptionBlock(sub: SubscriptionFacts, nowMs: number): BlockReason | null {
  if (!sub) return "no_subscription";
  if ((ENTITLED_STATUSES as readonly string[]).includes(sub.status)) return null;
  if (sub.status === "past_due") {
    const graceEnds = sub.lastEventAt * 1000 + PAST_DUE_GRACE_DAYS * 86_400_000;
    return PAST_DUE_GRACE_DAYS > 0 && nowMs < graceEnds ? null : "past_due";
  }
  switch (sub.status) {
    case "incomplete":
    case "incomplete_expired":
    case "unpaid":
    case "canceled":
    case "paused":
      return sub.status;
    default:
      return "inactive";
  }
}

export function payScreenCopy(reason: BlockReason, plan: PlanId | null) {
  const title = plan === "brokerage" ? "Broker" : plan === "professional" ? "Professional" : "paid";
  switch (reason) {
    case "incomplete":
      return {
        heading: "Your first payment hasn't gone through.",
        body: `Your ${title} plan opens as soon as Stripe confirms the payment. If a payment is still pending, this page updates by itself. If the card was declined, fix the payment below.`,
      };
    case "past_due":
      return {
        heading: "Your last payment failed.",
        body: "Your boats are saved and waiting. Update the card or pay the open invoice and everything opens again.",
      };
    case "unpaid":
    case "paused":
    case "inactive":
      return {
        heading: "Your subscription isn't active.",
        body: "Your boats are saved and waiting. Pay the open invoice or update the card and everything opens again.",
      };
    case "canceled":
    case "incomplete_expired":
      return {
        heading: "Your subscription has ended.",
        body: "Your boats are saved and waiting. Start a new subscription to open them again.",
      };
    case "over_cap":
      return {
        heading: "This account holds more boats than Free covers.",
        body: "Free covers one boat. Your boats are saved and waiting. Subscribe to open them again.",
      };
    case "broker_lapsed":
      return {
        heading: "Your Broker's subscription isn't current.",
        body: "A linked Broker pays for your boats, and their subscription has lapsed. Ask them to pay, or leave their desk and pay for yourself.",
      };
    case "no_subscription":
    default:
      return {
        heading: `Pay to open your ${title} account.`,
        body: `${title === "paid" ? "This plan" : `The ${title} plan`} opens as soon as the first payment goes through. Nothing is lost while you wait.`,
      };
  }
}
