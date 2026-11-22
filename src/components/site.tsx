import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link to="/" className="font-display text-2xl text-ink">
          Yacht Pad
        </Link>
        <nav className="flex items-center gap-5 text-sm font-semibold">
          <Link to="/privacy" className="text-muted hover:text-ink">
            Privacy
          </Link>
          <Link to="/terms" className="text-muted hover:text-ink">
            Terms
          </Link>
          <Link to="/support" className="text-muted hover:text-ink">
            Support
          </Link>
          <Link to="/login" className="rounded-full bg-tide px-4 py-2 text-paper hover:bg-tide-deep">
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-card">
      <div className="mx-auto max-w-5xl px-5 py-8 text-sm text-muted">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="font-display text-lg text-ink">Yacht Pad</p>
          <nav className="flex gap-4 font-semibold">
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
            <Link to="/support" className="hover:text-ink">
              Support
            </Link>
          </nav>
        </div>
        <p className="mt-4">© 2026 Yacht Pad LLC. All rights reserved.</p>
        <p className="mt-1">
          Questions: <a className="font-semibold text-tide" href="mailto:support@getyachtpad.com">support@getyachtpad.com</a>
        </p>
      </div>
    </footer>
  );
}

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
