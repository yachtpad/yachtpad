import { useRef, useState } from "react";
import { Button } from "@/components/ui";
import { changePlan, startCheckout } from "@/lib/pay-api";
import { capMessage, type PlanId } from "@/lib/plans";
import { refreshDesk, useBroker } from "@/lib/store";

/** Shown when an account hits its boat cap: Free → Professional, Professional → Broker. */
export function UpgradePrompt({ plan }: { plan: PlanId }) {
  const setPlanLocal = useBroker((state) => state.setPlanLocal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const cap = capMessage(plan);
  if (!cap) return null;
  const next = cap.upgradeTo;

  async function upgrade() {
    if (pending.current) return; // Double-click guard.
    pending.current = true;
    setError("");
    setBusy(true);
    try {
      // A live subscription moves in place, keeping its interval. Otherwise save the plan, then open Checkout.
      const changed = await changePlan({ data: { plan: next } });
      if (changed.kind === "checkout") {
        window.location.href = changed.url;
        return;
      }
      setPlanLocal(next);
      await refreshDesk();
      if (changed.kind === "saved") {
        const result = await startCheckout({ data: { interval: "monthly" } });
        if (result.kind === "checkout") {
          window.location.href = result.url;
          return;
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the upgrade.");
    }
    pending.current = false;
    setBusy(false);
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <p className="text-lg text-ink">{cap.text}</p>
      <div className="mt-3">
        <Button onClick={() => void upgrade()} disabled={busy}>
          {busy ? "Opening Stripe…" : next === "professional" ? "Upgrade to Professional — $15/month" : "Upgrade to Broker — $5/boat/month"}
        </Button>
      </div>
      {error ? <p className="mt-3 text-base text-brass">{error}</p> : null}
    </div>
  );
}
