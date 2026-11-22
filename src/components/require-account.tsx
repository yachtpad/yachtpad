import type { ReactNode } from "react";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Screen } from "@/components/ui";

export function RequireAccount({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  if (isPending) {
    return (
      <Screen>
        <p className="text-lg text-muted">Checking your account…</p>
      </Screen>
    );
  }
  if (!user) return <RedirectToSignIn />;
  return children;
}
