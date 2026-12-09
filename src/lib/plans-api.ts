import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { paidAccessMiddleware } from "@/lib/auth/paid-middleware";
import { getSql } from "@/lib/db";
import { asBoat } from "@/lib/boats-api";
import { coverLinkedProfessional, hasLiveSubscription, syncSubscriptionQuantity } from "@/lib/pay-api";
import { isPlanId, type PlanId } from "@/lib/plans";
import type { Boat } from "@/lib/types";
import type { AccessView } from "@/lib/access";

export type DeskInvite = { id: string; name: string; email: string };

export type DeskSeat = {
  linkId: string;
  status: "pending" | "active";
  professionalId: string;
  name: string;
  email: string;
  boats: Boat[];
};

export type AccountView = {
  plan: PlanId | null;
  /** Paywall state. When blocked, invites and desk come back empty: no boat data leaves the server. */
  access: AccessView;
  invites: DeskInvite[];
  desk: DeskSeat[];
};

function boatsFrom(rows: { data: string }[]) {
  const boats: Boat[] = [];
  for (const row of rows) {
    try {
      const boat = asBoat(JSON.parse(row.data) as unknown);
      if (boat) boats.push(boat);
    } catch {
      // Skip a damaged row.
    }
  }
  return boats;
}

export const getAccount = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<AccountView> => {
    const sql = await getSql();
    const plans = await sql<{ plan: string }>`select plan from account_plans where user_id = ${context.userId}`;
    const plan = isPlanId(plans[0]?.plan) ? plans[0].plan : null;

    // Account state stays readable while blocked (the pay screen needs it), but never the desk's boats.
    const { accessFor } = await import("@/lib/access.server");
    const access = await accessFor(context.userId);
    if (access.blocked) return { plan, access, invites: [], desk: [] };

    const incoming = await sql<{ id: string; name: string; email: string }>`
      select desk_links.id, "user".name, "user".email
      from desk_links
      join "user" on "user".id = desk_links.brokerage_id
      where desk_links.professional_id = ${context.userId} and desk_links.status = 'pending'
    `;

    const outgoing = await sql<{ id: string; status: "pending" | "active"; professional_id: string; name: string; email: string }>`
      select desk_links.id, desk_links.status, desk_links.professional_id, "user".name, "user".email
      from desk_links
      join "user" on "user".id = desk_links.professional_id
      where desk_links.brokerage_id = ${context.userId}
      order by desk_links.created_at
    `;

    const desk: DeskSeat[] = [];
    for (const link of outgoing) {
      const rows =
        link.status === "active"
          ? await sql<{ data: string }>`
              select data from boats where user_id = ${link.professional_id} order by updated_at desc
            `
          : [];
      desk.push({
        linkId: link.id,
        status: link.status,
        professionalId: link.professional_id,
        name: link.name,
        email: link.email,
        boats: boatsFrom(rows),
      });
    }

    return { plan, access, invites: incoming, desk };
  });

export const setPlan = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { plan: string }) => {
    if (!isPlanId(input?.plan)) throw new Error("Choose Personal, Professional, or Brokerage.");
    return { plan: input.plan };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const current = await sql<{ plan: string }>`select plan from account_plans where user_id = ${context.userId}`;
    if (current[0]?.plan !== data.plan && (await hasLiveSubscription(context.userId))) {
      // A paid plan change has to move the Stripe subscription too; changePlan does both.
      throw new Error("This account has a subscription. Change plans from the billing card so Stripe stays in step.");
    }
    if (data.plan === "personal") {
      const rows = await sql<{ id: string }>`select id from boats where user_id = ${context.userId}`;
      if (rows.length > 1) {
        throw new Error("A Personal account holds one boat. Delete the extras, or choose Professional.");
      }
    }
    if (data.plan !== "brokerage") {
      await sql`delete from desk_links where brokerage_id = ${context.userId}`;
    }
    await sql`
      insert into account_plans (user_id, plan)
      values (${context.userId}, ${data.plan})
      on conflict (user_id) do update set plan = excluded.plan
    `;
    return { ok: true as const };
  });

export const inviteProfessional = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: { email: string }) => {
    const email = input?.email?.trim().toLowerCase() ?? "";
    if (!email.includes("@") || email.length > 200) throw new Error("Use the professional's email.");
    return { email };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const mine = await sql<{ plan: string }>`select plan from account_plans where user_id = ${context.userId}`;
    if (mine[0]?.plan !== "brokerage") throw new Error("Only a Brokerage account can link a professional.");

    const people = await sql<{ id: string; email: string }>`
      select id, email from "user" where lower(email) = ${data.email}
    `;
    const person = people[0];
    if (!person) throw new Error("No Yacht Pad account uses that email yet.");
    if (person.id === context.userId) throw new Error("That is your own email.");

    const theirs = await sql<{ plan: string }>`select plan from account_plans where user_id = ${person.id}`;
    if (theirs[0]?.plan !== "professional") {
      throw new Error("That account is not Professional. Only a Professional can join a desk.");
    }

    const existing = await sql<{ status: string }>`
      select status from desk_links where brokerage_id = ${context.userId} and professional_id = ${person.id}
    `;
    if (existing[0]?.status === "active") throw new Error("That professional is already on your desk.");
    if (existing[0]?.status === "pending") throw new Error("That link is already waiting for them.");

    await sql`
      insert into desk_links (id, brokerage_id, professional_id, status)
      values (${crypto.randomUUID()}, ${context.userId}, ${person.id}, 'pending')
    `;
    return { ok: true as const };
  });

export const answerInvite = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: { id: string; accept: boolean }) => {
    if (!input || typeof input.id !== "string" || input.id.length < 8) throw new Error("Missing link.");
    return { id: input.id, accept: input.accept === true };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (data.accept) {
      const links = await sql<{ brokerage_id: string }>`
        update desk_links set status = 'active'
        where id = ${data.id} and professional_id = ${context.userId} and status = 'pending'
        returning brokerage_id
      `;
      if (links[0]) {
        // The Broker now pays for these boats: raise its quantity and stop the professional's own renewal.
        await syncSubscriptionQuantity(links[0].brokerage_id);
        await coverLinkedProfessional(context.userId);
      }
    } else {
      await sql`delete from desk_links where id = ${data.id} and professional_id = ${context.userId}`;
    }
    return { ok: true as const };
  });

export const unlinkDesk = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => {
    if (!input || typeof input.id !== "string" || input.id.length < 8) throw new Error("Missing link.");
    return input;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const links = await sql<{ brokerage_id: string; status: string }>`
      delete from desk_links
      where id = ${data.id} and (brokerage_id = ${context.userId} or professional_id = ${context.userId})
      returning brokerage_id, status
    `;
    // The Broker stops paying for that professional's boats. The professional is back to $15 and pays from the billing card.
    if (links[0]?.status === "active") await syncSubscriptionQuantity(links[0].brokerage_id);
    return { ok: true as const };
  });
