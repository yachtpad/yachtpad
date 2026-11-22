export const PLAN_IDS = ["personal", "professional", "brokerage"] as const;

export type PlanId = (typeof PLAN_IDS)[number];

export const BOAT_PRICE = 5;

export const PLANS: { id: PlanId; title: string; price: string; say: string }[] = [
  { id: "personal", title: "Personal", price: "Free", say: "One boat on file. Open it and change it whenever you want." },
  { id: "professional", title: "Professional", price: "1 free, then $5", say: "The first boat is free. Each boat after that is $5." },
  {
    id: "brokerage",
    title: "Brokerage",
    price: "$5 a boat",
    say: "$5 for each boat on this account, and another $5 for each boat on a linked professional.",
  },
];

export function isPlanId(value: unknown): value is PlanId {
  return value === "personal" || value === "professional" || value === "brokerage";
}

export function planTitle(plan: PlanId) {
  return PLANS.find((item) => item.id === plan)?.title ?? "Account";
}

export function accountBill(plan: PlanId, ownBoats: number, linkedBoats: number) {
  if (plan === "personal") {
    return { amount: 0, detail: "Free. One boat, and you can change it whenever." };
  }
  if (plan === "professional") {
    const paid = Math.max(0, ownBoats - 1);
    return {
      amount: paid * BOAT_PRICE,
      detail: paid === 0 ? "The first boat is free." : `First boat free. ${paid} more at $${BOAT_PRICE}.`,
    };
  }
  const own = Math.max(0, ownBoats);
  const linked = Math.max(0, linkedBoats);
  return {
    amount: (own + linked) * BOAT_PRICE,
    detail: `$${BOAT_PRICE} × ${own} of yours, and $${BOAT_PRICE} × ${linked} on linked professionals.`,
  };
}
