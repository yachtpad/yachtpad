import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { paidAccessMiddleware } from "@/lib/auth/paid-middleware";
import { getSql } from "@/lib/db";
import { cancelSubscriptionForDeletedAccount, syncBoatBilling, syncSubscriptionQuantity } from "@/lib/pay-api";
import { canAddBoat, capMessage } from "@/lib/plans";
import { blankBoat, emptyPerson, type Boat } from "@/lib/types";

export function asBoat(value: unknown): Boat | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<Boat>;
  if (typeof record.id !== "string" || record.id.length < 1 || record.id.length > 80) return null;
  const base = blankBoat(record.id);
  return {
    ...base,
    ...record,
    id: record.id,
    practice: false,
    owner: { ...emptyPerson(), ...(record.owner ?? {}) },
    captain: { ...emptyPerson(), ...(record.captain ?? {}) },
    engines: Array.isArray(record.engines) ? record.engines : [],
    gear: Array.isArray(record.gear) ? record.gear : [],
    helms: Array.isArray(record.helms) ? record.helms : [],
    helmCount: typeof record.helmCount === "number" ? record.helmCount : null,
    docs: record.docs ?? {},
    outside: record.outside ?? {},
    safety: record.safety ?? {},
    dock: record.dock ?? {},
    trial: record.trial ?? {},
    trialNote: typeof record.trialNote === "string" ? record.trialNote : "",
  };
}

export const listBoats = createServerFn({ method: "GET" })
  .middleware([paidAccessMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{ data: string }>`
      select data from boats where user_id = ${context.userId} order by updated_at desc
    `;
    const boats: Boat[] = [];
    for (const row of rows) {
      try {
        const boat = asBoat(JSON.parse(row.data) as unknown);
        if (boat) boats.push(boat);
      } catch {
        // Skip a damaged row rather than blocking the rest of the account.
      }
    }
    return boats;
  });

export const saveBoat = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: Boat) => {
    const boat = asBoat(input);
    if (!boat) throw new Error("That boat profile is not valid.");
    if (JSON.stringify(boat).length > 500_000) throw new Error("That boat profile is too large.");
    return boat;
  })
  .handler(async ({ context, data: boat }) => {
    const sql = await getSql();
    const plans = await sql<{ plan: string }>`select plan from account_plans where user_id = ${context.userId}`;
    const plan = plans[0]?.plan;
    if (plan !== "personal" && plan !== "professional" && plan !== "brokerage") {
      throw new Error("Choose an account type first.");
    }
    const existing = await sql<{ user_id: string }>`select user_id from boats where id = ${boat.id}`;
    if (existing[0] && existing[0].user_id !== context.userId) {
      throw new Error("That boat belongs to another account.");
    }
    if (!existing[0]) {
      // Plan caps apply to new boats only; edits to existing boats always save.
      const owned = await sql<{ id: string }>`select id from boats where user_id = ${context.userId}`;
      if (!canAddBoat(plan, owned.length)) throw new Error(capMessage(plan)?.text ?? "This account is full.");
    }
    const json = JSON.stringify(boat);
    await sql`
      insert into boats (id, user_id, data, updated_at)
      values (${boat.id}, ${context.userId}, ${json}, now())
      on conflict (id) do update
      set data = excluded.data, updated_at = now()
      where boats.user_id = ${context.userId}
    `;
    if (!existing[0]) await syncBoatBilling(context.userId);
    return { ok: true as const };
  });

export const deleteBoat = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: { id: string }) => {
    if (!input || typeof input.id !== "string" || input.id.length < 1 || input.id.length > 80) {
      throw new Error("Missing boat.");
    }
    return input;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`delete from boats where id = ${data.id} and user_id = ${context.userId}`;
    await syncBoatBilling(context.userId);
    return { ok: true as const };
  });

export const saveDeskBoat = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: { professionalId: string; boat: Boat }) => {
    const boat = asBoat(input?.boat);
    if (!boat) throw new Error("That boat profile is not valid.");
    if (!input.professionalId || input.professionalId.length > 80) throw new Error("Missing professional.");
    if (JSON.stringify(boat).length > 500_000) throw new Error("That boat profile is too large.");
    return { professionalId: input.professionalId, boat };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const links = await sql<{ id: string }>`
      select id from desk_links
      where brokerage_id = ${context.userId}
        and professional_id = ${data.professionalId}
        and status = 'active'
    `;
    if (!links[0]) throw new Error("That professional is not on your desk.");
    const existing = await sql<{ user_id: string }>`select user_id from boats where id = ${data.boat.id}`;
    if (existing[0] && existing[0].user_id !== data.professionalId) {
      throw new Error("That boat belongs to another account.");
    }
    const json = JSON.stringify(data.boat);
    await sql`
      insert into boats (id, user_id, data, updated_at)
      values (${data.boat.id}, ${data.professionalId}, ${json}, now())
      on conflict (id) do update
      set data = excluded.data, updated_at = now()
      where boats.user_id = ${data.professionalId}
    `;
    if (!existing[0]) await syncSubscriptionQuantity(context.userId);
    return { ok: true as const };
  });

export const deleteDeskBoat = createServerFn({ method: "POST" })
  .middleware([paidAccessMiddleware])
  .validator((input: { professionalId: string; id: string }) => {
    if (!input?.professionalId || !input.id || input.id.length > 80) throw new Error("Missing boat.");
    return input;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const links = await sql<{ id: string }>`
      select id from desk_links
      where brokerage_id = ${context.userId}
        and professional_id = ${data.professionalId}
        and status = 'active'
    `;
    if (!links[0]) throw new Error("That professional is not on your desk.");
    await sql`delete from boats where id = ${data.id} and user_id = ${data.professionalId}`;
    await syncSubscriptionQuantity(context.userId);
    return { ok: true as const };
  });

export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { confirm: string }) => {
    if (!input || input.confirm !== "DELETE") throw new Error("Type DELETE to confirm.");
    return input;
  })
  .handler(async ({ context }) => {
    const sql = await getSql();
    const people = await sql<{ email: string }>`select email from "user" where id = ${context.userId}`;
    const email = people[0]?.email ?? "";
    // Stop billing first, while the billing row still says which subscription is theirs.
    await cancelSubscriptionForDeletedAccount(context.userId);
    const brokers = await sql<{ brokerage_id: string }>`
      select brokerage_id from desk_links where professional_id = ${context.userId} and status = 'active'
    `;
    await sql`delete from boats where user_id = ${context.userId}`;
    if (email) await sql`delete from verification where identifier = ${email}`;
    // Cascades to account_plans, desk_links, and billing_subscriptions.
    await sql`delete from "user" where id = ${context.userId}`;
    // Brokers that covered this professional stop paying for those boats.
    for (const broker of brokers) await syncSubscriptionQuantity(broker.brokerage_id);
    return { ok: true as const };
  });
