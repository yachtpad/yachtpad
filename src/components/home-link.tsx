import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function HomeLink({
  className,
  children = "Yacht Pad",
  ink = false,
}: {
  className?: string;
  children?: ReactNode;
  ink?: boolean;
}) {
  return (
    <Link
      to="/"
      aria-label="Yacht Pad home"
      className={cn(
        "inline-block no-underline outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
        ink ? "focus-visible:ring-offset-ink" : "focus-visible:ring-offset-paper",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function BrandKicker() {
  return <HomeLink className="text-sm font-semibold text-tide" />;
}
