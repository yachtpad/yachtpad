import { createFileRoute, Link } from "@tanstack/react-router";
import { SitePage } from "@/components/site";

export const Route = createFileRoute("/pay/success")({
  component: Paid,
});

function Paid() {
  return (
    <SitePage>
      <h1 className="font-display text-4xl text-ink">Payment received</h1>
      <p className="mt-4 max-w-xl text-lg text-muted">
        The card went through. Your boats open as soon as Stripe confirms it, which usually takes a few seconds. If your plan or boat count changes later, use the same Pay button to update it.
      </p>
      <p className="mt-6">
        <Link to="/" className="font-semibold text-tide">
          Back to your boats
        </Link>
      </p>
    </SitePage>
  );
}
