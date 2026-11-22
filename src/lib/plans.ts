export const PLAN_IDS = ["personal", "professional", "brokerage"] as const;

export type PlanId = (typeof PLAN_IDS)[number];

export type PaidPlanId = Exclude<PlanId, "personal">;

export type BillingInterval = "monthly" | "yearly";

export const BOAT_PRICE = 5;

/** Dollars per interval. Professional is a flat seat; Broker is per boat. */
export const PRICES: Record<PaidPlanId, Record<BillingInterval, number>> = {
  professional: { monthly: 15, yearly: 150 },
  brokerage: { monthly: BOAT_PRICE, yearly: 50 },
};

/** Server-side env vars holding the live Stripe Price IDs. */
export const PRICE_ENV: Record<PaidPlanId, Record<BillingInterval, string>> = {
  professional: { monthly: "STRIPE_PRICE_PROFESSIONAL_MONTHLY", yearly: "STRIPE_PRICE_PROFESSIONAL_YEARLY" },
  brokerage: { monthly: "STRIPE_PRICE_BROKER_MONTHLY", yearly: "STRIPE_PRICE_BROKER_YEARLY" },
};

/** Most boats a plan can hold on its own account. Broker has no cap. */
export const BOAT_CAP: Record<PlanId, number> = { personal: 1, professional: 5, brokerage: Infinity };

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === "monthly" || value === "yearly";
}

export function canAddBoat(plan: PlanId | null, boatCount: number) {
  return !plan || boatCount < BOAT_CAP[plan];
}

export function capMessage(plan: PlanId): { text: string; upgradeTo: PaidPlanId } | null {
  if (plan === "personal") {
    return { text: "Free accounts cover one boat — upgrade to Professional for up to five", upgradeTo: "professional" };
  }
  if (plan === "professional") {
    return { text: "Professional covers up to five boats — upgrade to Broker for no cap", upgradeTo: "brokerage" };
  }
  return null;
}

/** Gentle nudge for a Professional who keeps one boat or none. */
export function freeHint(plan: PlanId | null, boatCount: number) {
  return plan === "professional" && boatCount <= 1 ? "With one boat, the Free plan would cover you." : null;
}

export function intervalWord(interval: BillingInterval) {
  return interval === "yearly" ? "year" : "month";
}

export const PLANS: { id: PlanId; title: string; price: string; say: string }[] = [
  {
    id: "personal",
    title: "Free",
    price: "Free",
    say: "One boat, zero dollars. Everything a solo owner needs to track maintenance, documents, and sea trials.",
  },
  {
    id: "professional",
    title: "Professional",
    price: "$15/mo or $150/yr",
    say: "Fifteen a month, or one-fifty a year. Up to five boats, priority support, and the upgrade path when you outgrow Free.",
  },
  {
    id: "brokerage",
    title: "Broker",
    price: "$5/boat/mo or $50/boat/yr",
    say: "Five dollars per boat per month, or fifty per boat yearly. No cap, built for brokerages and fleets managing other people's vessels alongside their own.",
  },
];

export function isPlanId(value: unknown): value is PlanId {
  return value === "personal" || value === "professional" || value === "brokerage";
}

export function planTitle(plan: PlanId) {
  return PLANS.find((item) => item.id === plan)?.title ?? "Account";
}

export function accountBill(plan: PlanId, ownBoats: number, linkedBoats: number, interval: BillingInterval = "monthly") {
  if (plan === "personal") {
    return { amount: 0, detail: "Free. One boat, and you can change it whenever." };
  }
  const per = intervalWord(interval);
  if (plan === "professional") {
    const amount = PRICES.professional[interval];
    return { amount, detail: `$${amount} a ${per}, up to five boats.` };
  }
  const price = PRICES.brokerage[interval];
  const own = Math.max(0, ownBoats);
  const linked = Math.max(0, linkedBoats);
  return {
    amount: (own + linked) * price,
    detail: `$${price} a ${per} × ${own} of yours, and $${price} × ${linked} on linked professionals.`,
  };
}
