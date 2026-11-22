import { createServerFn } from "@tanstack/react-start";
import Stripe from "stripe";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { accountBill, BOAT_PRICE, isPlanId } from "@/lib/plans";

function stripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Payments are not set up yet.");
  return new Stripe(key);
}

function origin() {
  return process.env.BETTER_AUTH_URL?.trim() || "https://getyachtpad.com";
}

async function billFor(userId: string) {
  const sql = await getSql();
  const plans = await sql<{ plan: string }>`select plan from account_plans where user_id = ${userId}`;
  const plan = isPlanId(plans[0]?.plan) ? plans[0].plan : null;
  if (!plan || plan === "personal") return { plan, amount: 0, paidBoats: 0 };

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
  const bill = accountBill(plan, own.length, linked);
  const paidBoats = Math.round(bill.amount / BOAT_PRICE);
  return { plan, amount: bill.amount, paidBoats, detail: bill.detail };
}

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const bill = await billFor(context.userId);
    if (bill.amount <= 0 || bill.paidBoats <= 0) {
      throw new Error("Nothing to pay. The first boat is free on Professional, and Personal is free.");
    }

    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Yacht Pad boat",
              description: "One boat on a Professional or Brokerage account, billed monthly.",
            },
            unit_amount: BOAT_PRICE * 100,
            recurring: { interval: "month" },
          },
          quantity: bill.paidBoats,
        },
      ],
      success_url: `${origin()}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin()}/`,
      client_reference_id: context.userId,
      metadata: { userId: context.userId, paidBoats: String(bill.paidBoats) },
    });

    if (!session.url) throw new Error("Stripe did not return a checkout link.");
    return { url: session.url };
  });
