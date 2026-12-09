import { useEffect, useRef, useState } from "react";
import { DeleteAccount } from "@/components/delete-account";
import { Button, Screen, TextButton } from "@/components/ui";
import { payScreenCopy, type AccessView } from "@/lib/access";
import { UserButton } from "@/lib/auth/gates";
import { changePlan, fixPayment, getBill, startCheckout, type ChangeResult } from "@/lib/pay-api";
import { unlinkDesk } from "@/lib/plans-api";
import { PRICES, intervalWord, planTitle, type BillingInterval, type PaidPlanId } from "@/lib/plans";
import { refreshAccess, useBroker } from "@/lib/store";

const FIX_REASONS = ["incomplete", "past_due", "unpaid", "paused", "inactive"];

/**
 * Shown instead of the app while a paid plan has no paid, current subscription. The server refuses
 * every boat and data call in the same state; this screen only explains it and points at the fix.
 */
export function PayScreen({ access }: { access: AccessView }) {
  const plan = access.plan;
  const reason = access.reason ?? "no_subscription";
  const copy = payScreenCopy(reason, plan);
  const setPlanLocal = useBroker((state) => state.setPlanLocal);
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const [amount, setAmount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const fixing = FIX_REASONS.includes(reason);
  const paidPlan = plan && plan !== "personal" ? plan : null;
  // The other paid plan, offered next to Switch to Free so users can move between Professional and Broker.
  // Not while a payment needs fixing (a new Checkout could start a second subscription) or on a Broker-covered desk.
  const otherPaid: PaidPlanId | null =
    paidPlan && !fixing && reason !== "broker_lapsed" ? (paidPlan === "professional" ? "brokerage" : "professional") : null;

  // Pick up the payment as soon as Stripe confirms it, without a reload.
  useEffect(() => {
    const timer = window.setInterval(() => void refreshAccess().catch(() => undefined), 6000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!paidPlan || fixing) return;
    let live = true;
    getBill({ data: { interval } })
      .then((bill) => live && setAmount(bill.amount))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [paidPlan, interval, fixing]);

  async function run(job: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setError("");
    setBusy(true);
    try {
      await job();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    }
    lock.current = false;
    setBusy(false);
  }

  function go(result: ChangeResult | { url: string }) {
    if (!("kind" in result) || result.kind === "checkout") window.location.href = result.url;
  }

  const price = paidPlan === "brokerage" ? PRICES.brokerage[interval] : paidPlan ? PRICES.professional[interval] : 0;
  // A Broker pays for at least one boat, even before the first is added.
  const due = paidPlan === "brokerage" ? Math.max(amount ?? 0, price) : (amount ?? price);

  return (
    <Screen>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-tide">Yacht Pad</p>
        <UserButton />
      </div>
      <h1 className="mt-2 font-display text-4xl leading-tight text-ink">{copy.heading}</h1>
      <p className="mt-3 text-lg text-pretty text-muted">{copy.body}</p>

      {reason === "broker_lapsed" ? (
        <div className="mt-6 grid gap-3">
          {access.brokerLinkId ? (
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await unlinkDesk({ data: { id: access.brokerLinkId ?? "" } });
                  await refreshAccess();
                })
              }
            >
              Leave the Broker's desk
            </Button>
          ) : null}
        </div>
      ) : fixing ? (
        <div className="mt-6 grid gap-3">
          <Button disabled={busy} onClick={() => void run(async () => go(await fixPayment()))}>
            {busy ? "Opening Stripe…" : reason === "past_due" ? "Update card or pay now" : "Fix the payment"}
          </Button>
          <Button tone="quiet" disabled={busy} onClick={() => void run(refreshAccess)}>
            Check again
          </Button>
        </div>
      ) : paidPlan || reason === "over_cap" ? (
        <div className="mt-6 rounded-2xl border border-line bg-card px-4 py-4">
          {paidPlan ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-tide">{planTitle(paidPlan)}</p>
                <div className="flex gap-1 rounded-full border border-line p-1 text-sm font-semibold">
                  {(["monthly", "yearly"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={interval === option}
                      onClick={() => setInterval(option)}
                      className={interval === option ? "rounded-full bg-accent px-3 py-1 text-ink" : "rounded-full px-3 py-1 text-muted"}
                    >
                      {option === "monthly" ? "Monthly" : "Yearly"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1">
                <span className="font-display text-4xl text-ink">${due}</span>
                <span className="ml-2 text-base text-muted">
                  billed {interval === "yearly" ? "yearly" : "monthly"}
                  {paidPlan === "brokerage" ? `, $${price} a boat a ${intervalWord(interval)}` : ""}
                </span>
              </p>
              <div className="mt-4">
                <Button disabled={busy} onClick={() => void run(async () => go(await startCheckout({ data: { interval } })))}>
                  {busy ? "Opening Stripe…" : `Pay $${due} with card`}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-lg text-ink">
                You have {access.boatCount} boats. Professional holds up to five at $15 a month. Broker has no cap at $5 a boat a month.
              </p>
              <div className="mt-4 grid gap-3">
                {(access.boatCount <= 5 ? (["professional", "brokerage"] as const) : (["brokerage"] as const)).map((next) => (
                  <Button
                    key={next}
                    tone={next === "professional" ? "primary" : "quiet"}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const changed = await changePlan({ data: { plan: next } });
                        setPlanLocal(next);
                        go(changed.kind === "saved" ? await startCheckout({ data: { interval: "monthly" } }) : changed);
                      })
                    }
                  >
                    {next === "professional" ? "Subscribe to Professional — $15/month" : "Subscribe to Broker — $5/boat/month"}
                  </Button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}

      {error ? <p className="mt-4 text-base text-brass">{error}</p> : null}

      {otherPaid || access.canFallBackToFree ? (
        <div className="mt-6">
          <p className="text-base text-muted">
            {access.canFallBackToFree ? "Not ready to pay? Free covers one boat and costs nothing." : "Want a different plan?"}
          </p>
          <div className="flex flex-wrap items-center gap-x-3">
            {otherPaid ? (
              <>
                <TextButton
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      // Same path as the Home upgrade: save the plan, then Stripe Checkout for that plan.
                      const changed = await changePlan({ data: { plan: otherPaid, interval } });
                      setPlanLocal(otherPaid);
                      const next = changed.kind === "saved" ? await startCheckout({ data: { interval } }) : changed;
                      go(next);
                      const leaving = !("kind" in next) || next.kind === "checkout";
                      if (!leaving) await refreshAccess();
                    })
                  }
                >
                  Switch to {planTitle(otherPaid)}
                </TextButton>
                {access.canFallBackToFree ? (
                  <span aria-hidden="true" className="text-muted">
                    ·
                  </span>
                ) : null}
              </>
            ) : null}
            {access.canFallBackToFree ? (
              <TextButton
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await changePlan({ data: { plan: "personal" } });
                    setPlanLocal("personal");
                    await refreshAccess();
                  })
                }
              >
                Switch to Free
              </TextButton>
            ) : null}
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-sm text-muted">
        Questions or a payment problem? Write <a className="font-semibold text-tide" href="mailto:support@getyachtpad.com">support@getyachtpad.com</a>.
      </p>
      <DeleteAccount />
    </Screen>
  );
}
