import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { HomeLink } from "@/components/home-link";

export function SiteHeader() {
  return (
    <header className="border-b border-line-on-ink bg-ink">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <HomeLink ink className="font-display text-2xl text-paper" />
        <nav className="flex items-center gap-5 text-sm font-semibold">
          <Link to="/privacy" className="text-muted-on-ink hover:text-accent">
            Privacy
          </Link>
          <Link to="/terms" className="text-muted-on-ink hover:text-accent">
            Terms
          </Link>
          <Link to="/support" className="text-muted-on-ink hover:text-accent">
            Support
          </Link>
          <Link to="/login" className="rounded-full bg-accent px-4 py-2 text-ink hover:bg-tide hover:text-paper">
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line-on-ink bg-ink">
      <div className="mx-auto max-w-5xl px-5 py-8 text-sm text-muted-on-ink">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <HomeLink ink className="font-display text-lg text-paper" />
          <nav className="flex gap-4 font-semibold">
            <Link to="/privacy" className="hover:text-accent">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-accent">
              Terms
            </Link>
            <Link to="/support" className="hover:text-accent">
              Support
            </Link>
          </nav>
        </div>
        <p className="mt-4">© 2026 Yacht Pad LLC. All rights reserved.</p>
        <p className="mt-1">
          Questions: <a className="font-semibold text-accent" href="mailto:support@getyachtpad.com">support@getyachtpad.com</a>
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
