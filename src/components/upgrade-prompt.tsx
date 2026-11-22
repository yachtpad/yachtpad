import { useState } from "react";
import { Button } from "@/components/ui";
import { startCheckout } from "@/lib/pay-api";
import { capMessage, type PlanId } from "@/lib/plans";
import { setPlan } from "@/lib/plans-api";
import { refreshDesk, useBroker } from "@/lib/store";

/** Shown when an account hits its boat cap: Free → Professional, Professional → Broker. */
export function UpgradePrompt({ plan }: { plan: PlanId }) {
  const setPlanLocal = useBroker((state) => state.setPlanLocal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cap = capMessage(plan);
  if (!cap) return null;
  const next = cap.upgradeTo;

  async function upgrade() {
    setError("");
    setBusy(true);
    try {
      await setPlan({ data: { plan: next } });
      setPlanLocal(next);
      await refreshDesk();
      const result = await startCheckout({ data: { interval: "monthly" } });
      window.location.href = result.url;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the upgrade.");
      setBusy(false);
    }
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
