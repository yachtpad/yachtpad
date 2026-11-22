import { Link } from "@tanstack/react-router";

export function LegalLinks() {
  return (
    <p className="mt-8 text-center text-sm text-muted">
      <Link to="/privacy" className="font-semibold text-tide">
        Privacy
      </Link>
      <span aria-hidden="true"> · </span>
      <Link to="/terms" className="font-semibold text-tide">
        Terms
      </Link>
      <span aria-hidden="true"> · </span>
      <Link to="/support" className="font-semibold text-tide">
        Support
      </Link>
    </p>
  );
}

export function RightsLine() {
  return <p className="mt-3 text-center text-sm text-muted">© 2026 Yacht Pad. All rights reserved.</p>;
}
