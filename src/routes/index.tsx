import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { DeleteAccount } from "@/components/delete-account";
import { BrandKicker } from "@/components/home-link";
import { LegalLinks, RightsLine } from "@/components/legal-links";
import { Marketing } from "@/components/marketing";
import { PayScreen } from "@/components/pay-screen";
import { Button, Field, Screen, Stack } from "@/components/ui";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { parseBoatFile } from "@/lib/export";
import { BOAT_CAP, PLANS, PRICES, accountBill, canAddBoat, freeHint, intervalWord, planTitle, type BillingInterval, type PlanId } from "@/lib/plans";
import { changePlan, getBill, openBillingPortal, startCheckout, type ChangeResult, type SubscriptionView } from "@/lib/pay-api";
import { answerInvite, inviteProfessional, setPlan, unlinkDesk } from "@/lib/plans-api";
import { chapterLabel, stepsFor } from "@/lib/steps";
import { newBoat, refreshDesk, useBoatsReady, useBroker } from "@/lib/store";
import { boatTitle, type Boat } from "@/lib/types";

export const Route = createFileRoute("/")({
  component: Home,
});

const PATH = ["The boat and the people", "Papers", "Walk around", "Motors, helms, and gear", "Safety", "Dock check", "Sea trial"];

function Home() {
  const { user, isPending } = useCurrentUserState();
  if (isPending || !user) return <Marketing />;
  return <HomeGate />;
}

function HomeGate() {
  const ready = useBoatsReady();
  const plan = useBroker((state) => state.plan);
  const access = useBroker((state) => state.access);
  if (!ready) {
    return (
      <Screen>
        <p className="text-lg text-muted">Opening your account…</p>
      </Screen>
    );
  }
  if (access.blocked) return <PayScreen access={access} />;
  if (!plan) return <PlanPicker />;
  return <HomeList />;
}

function PlanPicker() {
  const boats = useBroker((state) => state.boats);
  const setPlanLocal = useBroker((state) => state.setPlanLocal);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [error, setError] = useState("");

  async function choose(plan: PlanId) {
    setError("");
    setBusy(plan);
    try {
      await setPlan({ data: { plan } });
      setPlanLocal(plan);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save that account type.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <div className="flex items-start justify-between gap-3">
        <BrandKicker />
        <UserButton />
      </div>
      <h1 className="mt-2 font-display text-4xl leading-tight text-ink">Which account is this?</h1>
      <p className="mt-3 text-lg text-pretty text-muted">
        The walkthrough is the same. Free covers one boat. Professional is $15 a month or $150 a year for up to five boats. A Broker pays $5 a boat each month, or $50 a year, for its own boats and each boat on a linked professional.
      </p>
      <div className="mt-6 grid gap-3">
        {PLANS.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={busy !== null || boats.length > BOAT_CAP[item.id]}
            onClick={() => void choose(item.id)}
            className="rounded-2xl border border-line bg-card p-4 text-left disabled:opacity-50"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-display text-2xl text-ink">{item.title}</span>
              <span className="text-sm font-semibold text-tide">{item.price}</span>
            </span>
            <span className="mt-1 block text-base text-muted">{item.say}</span>
            {busy === item.id ? <span className="mt-2 block text-sm text-muted">Saving…</span> : null}
          </button>
        ))}
      </div>
      {boats.length > 1 ? (
        <p className="mt-4 text-base text-muted">
          This login already has {boats.length} boats, so {boats.length > BOAT_CAP.professional ? "Free and Professional are" : "Free is"} not available until you delete the extras.
        </p>
      ) : null}
      {error ? <p className="mt-4 text-base text-brass">{error}</p> : null}
      <LegalLinks />
      <RightsLine />
    </Screen>
  );
}

function HomeList() {
  const boats = useBroker((state) => state.boats);
  const plan = useBroker((state) => state.plan);
  const invites = useBroker((state) => state.invites);
  const desk = useBroker((state) => state.desk);
  const addBoat = useBroker((state) => state.addBoat);
  const addDeskBoat = useBroker((state) => state.addDeskBoat);
  const setPlanLocal = useBroker((state) => state.setPlanLocal);
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [linking, setLinking] = useState(false);
  const [changing, setChanging] = useState(false);
  const [paying, setPaying] = useState(false);
  const [interval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [serverBill, setServerBill] = useState<{ amount: number; detail: string; subscription: SubscriptionView | null } | null>(null);
  const [notice, setNotice] = useState("");
  const [billVersion, setBillVersion] = useState(0);
  // One billing action at a time, even on a fast double-click (state updates land a render late).
  const billingBusy = useRef(false);
  const syncedInterval = useRef(false);
  const linkedBoats = desk.filter((seat) => seat.status === "active").reduce((sum, seat) => sum + seat.boats.length, 0);
  const localBill = plan ? accountBill(plan, boats.length, linkedBoats, interval) : null;
  // The server knows when a Professional is covered by a linked Broker, so its number wins once it arrives.
  const bill = localBill && serverBill ? serverBill : localBill;
  const full = !canAddBoat(plan, boats.length);
  const nextCosts = plan === "brokerage";
  const boatPrice = `$${PRICES.brokerage[interval]} a ${intervalWord(interval)}`;
  const hint = freeHint(plan, boats.length);

  useEffect(() => {
    if (!plan || plan === "personal") return;
    let live = true;
    setServerBill(null);
    getBill({ data: { interval } })
      .then((result) => {
        if (!live) return;
        setServerBill(result);
        // Start the toggle on the interval the subscription already bills at.
        if (!syncedInterval.current && result.subscription?.interval) {
          syncedInterval.current = true;
          if (result.subscription.interval !== interval) setBillingInterval(result.subscription.interval);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [plan, interval, boats.length, linkedBoats, billVersion]);

  const subscription = serverBill?.subscription ?? null;
  const onThisPrice = subscription !== null && subscription.plan === plan && subscription.interval === interval;
  const payLabel = !subscription
    ? `Pay $${bill?.amount ?? 0} with card`
    : onThisPrice
      ? subscription.cancelAtPeriodEnd
        ? `Keep ${plan ? planTitle(plan) : "this plan"}: $${bill?.amount ?? 0} ${interval}`
        : null
      : `Switch to ${plan ? planTitle(plan) : ""} ${interval}: $${bill?.amount ?? 0}`;

  function afterChange(result: ChangeResult) {
    if (result.kind === "checkout") {
      window.location.href = result.url;
      return;
    }
    if (result.kind === "canceled") {
      const date = result.endsAt ? new Date(result.endsAt).toLocaleDateString() : "the end of the paid period";
      setNotice(`Auto-renew is off. Your plan stays until ${date}, then the account moves to Free. No further charges.`);
    } else if (result.kind === "updated") {
      setNotice(`Your subscription now bills ${planTitle(result.plan)} ${result.interval}. Stripe charges or credits the difference right away.`);
    } else if (result.kind === "current") {
      setNotice("Your subscription already bills this plan.");
    }
    setBillVersion((value) => value + 1);
  }

  async function manageBilling() {
    if (billingBusy.current) return;
    billingBusy.current = true;
    setError("");
    try {
      const result = await openBillingPortal();
      window.location.href = result.url;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open billing.");
      billingBusy.current = false;
    }
  }

  function start() {
    if (full) return;
    const boat = newBoat();
    addBoat(boat);
    void navigate({ to: "/boats/$boatId", params: { boatId: boat.id }, search: { view: "walk" } });
  }

  async function onImport(file: File) {
    setError("");
    if (full) return;
    const boat = parseBoatFile(await file.text());
    if (!boat) {
      setError("That file is not a Yacht Pad boat.");
      return;
    }
    addBoat(boat);
    void navigate({ to: "/boats/$boatId", params: { boatId: boat.id }, search: { view: "file" } });
  }

  async function link() {
    setError("");
    setLinking(true);
    try {
      await inviteProfessional({ data: { email } });
      setEmail("");
      await refreshDesk();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send that link.");
    } finally {
      setLinking(false);
    }
  }

  async function respond(id: string, accept: boolean) {
    setError("");
    try {
      await answerInvite({ data: { id, accept } });
      await refreshDesk();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update that link.");
    }
  }

  async function drop(id: string) {
    setError("");
    try {
      await unlinkDesk({ data: { id } });
      await refreshDesk();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove that link.");
    }
  }

  async function pay() {
    if (billingBusy.current) return;
    billingBusy.current = true;
    setError("");
    setNotice("");
    setPaying(true);
    try {
      const result = await startCheckout({ data: { interval } });
      afterChange(result);
      if (result.kind === "checkout") return; // Leaving for Stripe; keep the button disabled.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the payment.");
    }
    billingBusy.current = false;
    setPaying(false);
  }

  async function switchPlan(next: PlanId) {
    setError("");
    setChanging(false);
    if (boats.length > BOAT_CAP[next]) {
      setError(`${planTitle(next)} holds up to ${BOAT_CAP[next]} boat${BOAT_CAP[next] === 1 ? "" : "s"}. Delete the extras first.`);
      return;
    }
    if (billingBusy.current) return;
    billingBusy.current = true;
    setNotice("");
    try {
      // changePlan moves a live subscription in place (or turns off renewal for Free); otherwise it just saves the plan.
      const result = await changePlan({ data: { plan: next, interval } });
      if (result.kind === "saved" || result.kind === "updated" || result.kind === "current") setPlanLocal(next);
      afterChange(result);
      await refreshDesk();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change the account type.");
    } finally {
      billingBusy.current = false;
    }
  }

  const headline =
    plan === "personal" ? "A full profile for your boat." : plan === "brokerage" ? "A library for all your boats' profiles." : "A full profile for every boat.";

  return (
    <Screen>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <BrandKicker />
          {plan ? <StatusPill label={planTitle(plan)} /> : null}
        </div>
        <UserButton />
      </div>
      <h1 className="mt-2 font-display text-4xl leading-tight text-ink">{headline}</h1>
      <p className="mt-3 text-lg text-pretty text-muted">
        Follow the steps, from the first look through the sea trial. Each boat is saved to this account, and you can still download a file to share.
      </p>
      {bill ? (
        <div className="mt-4 rounded-2xl border border-line bg-card px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-tide">{interval === "yearly" ? "This year" : "This month"}</p>
            {plan !== "personal" ? (
              <div className="flex gap-1 rounded-full border border-line p-1 text-sm font-semibold">
                {(["monthly", "yearly"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={interval === option}
                    onClick={() => setBillingInterval(option)}
                    className={interval === option ? "rounded-full bg-accent px-3 py-1 text-ink" : "rounded-full px-3 py-1 text-muted"}
                  >
                    {option === "monthly" ? "Monthly" : "Yearly"}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <p className="mt-1">
            <span className="font-display text-4xl text-ink">${bill.amount}</span>
            <span className="ml-2 text-base text-muted">billed {interval}</span>
          </p>
          <p className="mt-2 text-base text-muted">{bill.detail}</p>
          {hint ? <p className="mt-2 text-sm text-muted">{hint}</p> : null}
          {subscription?.cancelAtPeriodEnd && subscription.periodEnd ? (
            <p className="mt-2 text-sm text-muted">Auto-renew is off. This plan ends {new Date(subscription.periodEnd).toLocaleDateString()}.</p>
          ) : null}
          {bill.amount > 0 || subscription ? (
            <>
              {payLabel && bill.amount > 0 ? (
                <button
                  type="button"
                  onClick={() => void pay()}
                  disabled={paying}
                  className="mt-4 flex min-h-12 w-full items-center justify-center rounded-full bg-accent text-lg font-semibold text-ink hover:bg-tide hover:text-paper disabled:opacity-50"
                >
                  {paying ? (subscription ? "Updating…" : "Opening Stripe…") : payLabel}
                </button>
              ) : null}
              {subscription ? (
                <button type="button" onClick={() => void manageBilling()} className="mt-3 text-base font-semibold text-tide">
                  Manage billing
                </button>
              ) : null}
              {notice ? <p className="mt-3 text-base text-muted">{notice}</p> : null}
            </>
          ) : (
            <p className="mt-3 text-base text-muted">Nothing due. Free accounts never need a card, and linked professionals are covered by their Broker.</p>
          )}
        </div>
      ) : null}

      {invites.length > 0 ? (
        <section className="mt-6 grid gap-3">
          {invites.map((invite) => (
            <div key={invite.id} className="rounded-2xl border border-line bg-card p-4">
              <p className="font-semibold text-ink">{invite.name} wants this account on their brokerage desk.</p>
              <p className="mt-1 text-base text-muted">{invite.email} would be able to open and edit your boats. You can remove the link later.</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Button onClick={() => void respond(invite.id, true)}>Accept</Button>
                <Button tone="quiet" onClick={() => void respond(invite.id, false)}>
                  No
                </Button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <div className="mt-6">
        <Stack>
          {full && plan ? <UpgradePrompt plan={plan} /> : <Button onClick={start}>Start a boat</Button>}
          {nextCosts ? <p className="text-base text-muted">The next boat is {boatPrice}.</p> : null}
          {full ? null : (
            <Button tone="quiet" onClick={() => fileRef.current?.click()}>
              Bring in a saved boat
            </Button>
          )}
          <input
            ref={fileRef}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onImport(file);
              event.target.value = "";
            }}
          />
          {error ? <p className="text-base text-brass">{error}</p> : null}
        </Stack>
      </div>

      <BoatCards title={plan === "personal" ? "Your boat" : "Your boats"} boats={boats} empty="No boats yet. Start with the button above." />

      {plan === "brokerage" ? (
        <section className="mt-10">
          <h2 className="font-display text-2xl text-ink">Desk</h2>
          <p className="mt-2 text-lg text-muted">Link a Professional account. They have to accept before you can see their boats.</p>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void link();
            }}
          >
            <Field label="Professional's email" type="email" value={email} placeholder="name@email.com" onChange={(event) => setEmail(event.target.value)} />
            <Button type="submit" disabled={linking}>
              {linking ? "Sending…" : "Send a link"}
            </Button>
          </form>
          <ul className="mt-4 grid gap-3">
            {desk.map((seat) => (
              <li key={seat.linkId} className="rounded-2xl border border-line bg-card p-4">
                <p className="font-display text-2xl text-ink">{seat.name}</p>
                <p className="mt-1 text-base text-muted">
                  {seat.email} · {seat.status === "pending" ? "Waiting for them to accept" : `${seat.boats.length} boat${seat.boats.length === 1 ? "" : "s"}`}
                </p>
                {seat.status === "active" ? (
                  <div className="mt-4">
                    <Button
                      onClick={() => {
                        const boat = newBoat();
                        addDeskBoat(seat.professionalId, boat);
                        void navigate({ to: "/boats/$boatId", params: { boatId: boat.id }, search: { view: "walk" } });
                      }}
                    >
                      Start a boat for them — {boatPrice} on this bill
                    </Button>
                  </div>
                ) : null}
                {seat.boats.length > 0 ? (
                  <ul className="mt-4 grid gap-3">
                    {seat.boats.map((boat) => (
                      <li key={boat.id}>
                        <BoatLinks boat={boat} />
                      </li>
                    ))}
                  </ul>
                ) : null}
                <button type="button" className="mt-4 min-h-11 text-base font-semibold text-tide" onClick={() => void drop(seat.linkId)}>
                  Remove link
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-10">
        <h2 className="font-display text-2xl text-ink">The steps</h2>
        <ol className="mt-4 grid gap-2">
          {PATH.map((label, index) => (
            <li key={label} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-tide text-sm font-semibold text-paper">
                {index + 1}
              </span>
              <span className="text-lg">{label}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <button type="button" className="min-h-11 text-base font-semibold text-tide" onClick={() => setChanging((value) => !value)}>
          {changing ? "Hide account types" : "Change account type"}
        </button>
        {changing ? (
          <div className="mt-3 grid gap-3">
            {PLANS.filter((item) => item.id !== plan).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={boats.length > BOAT_CAP[item.id]}
                onClick={() => void switchPlan(item.id)}
                className="rounded-2xl border border-line bg-card p-4 text-left disabled:opacity-50"
              >
                <span className="font-semibold text-ink">{item.title}</span>
                <span className="mt-1 block text-base text-muted">
                  {item.price}. {item.say}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </section>
      <LegalLinks />
      <DeleteAccount />
      <RightsLine />
    </Screen>
  );
}

function StatusPill({ label }: { label: string }) {
  return <span className="inline-flex items-center rounded-full bg-paper-deep px-3 py-1 text-xs font-semibold text-ink">{label}</span>;
}

function boatSpecLine(boat: Boat) {
  return [boat.year, boat.make, boat.length, boat.location].filter(Boolean).join(" · ");
}

function BoatCards({ title, boats, empty }: { title: string; boats: Boat[]; empty: string }) {
  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      {boats.length === 0 ? <p className="mt-3 text-lg text-muted">{empty}</p> : null}
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {boats.map((boat) => (
          <li key={boat.id} className="overflow-hidden rounded-2xl border border-line bg-card">
            <BoatLinks boat={boat} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BoatLinks({ boat }: { boat: Boat }) {
  const steps = stepsFor(boat);
  const current = steps.find((step) => step.id === boat.cursor) ?? steps[0];
  const index = Math.max(0, steps.findIndex((step) => step.id === current.id));
  const progress = Math.round((index / Math.max(1, steps.length - 1)) * 100);
  const ready = current.id === "done";
  const status = ready ? "Profile ready" : `Next: ${chapterLabel(current.chapter)}`;
  const specs = boatSpecLine(boat);
  return (
    <>
      <div className="flex h-36 items-end bg-ink px-4 py-3" aria-hidden="true">
        <p className="font-display text-xl text-paper">{boatTitle(boat)}</p>
      </div>
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill label={status} />
          {boat.practice ? <StatusPill label="Practice" /> : null}
        </div>
        <p className="mt-3 font-display text-2xl text-ink">{boatTitle(boat)}</p>
        {specs ? <p className="mt-1 text-base text-muted">{specs}</p> : null}
        {boat.owner.name ? <p className="mt-1 text-base text-muted">{boat.owner.name}</p> : null}
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-deep">
          <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link
            to="/boats/$boatId"
            params={{ boatId: boat.id }}
            search={{ view: "walk" }}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-accent px-3 font-semibold text-ink hover:bg-tide hover:text-paper"
          >
            Continue
          </Link>
          <Link
            to="/boats/$boatId"
            params={{ boatId: boat.id }}
            search={{ view: "file" }}
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-card px-3 font-semibold text-ink hover:bg-paper-deep"
          >
            Profile
          </Link>
        </div>
      </div>
    </>
  );
}
