import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button, Field, Stack } from "@/components/ui";
import { signOut } from "@/lib/auth/client";
import { deleteAccount } from "@/lib/boats-api";

export function DeleteAccount() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    setError("");
    setBusy(true);
    try {
      await deleteAccount({ data: { confirm } });
      await signOut().catch(() => undefined);
      void navigate({ to: "/login" });
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Could not delete the account.");
    }
  }

  if (!open) {
    return (
      <button type="button" className="mt-4 text-sm font-semibold text-muted" onClick={() => setOpen(true)}>
        Delete account
      </button>
    );
  }

  return (
    <div className="mt-6 rounded-2xl border border-line bg-card p-4">
      <p className="text-lg font-semibold text-ink">Delete this account?</p>
      <p className="mt-2 text-base text-pretty text-muted">
        This removes your name, email, password, and every boat on this account. Download any boat file you want to keep first. This cannot be undone.
      </p>
      <div className="mt-4">
        <Stack>
          <Field label="Type DELETE" value={confirm} placeholder="DELETE" onChange={(event) => setConfirm(event.target.value)} />
          {error ? <p className="text-base text-brass">{error}</p> : null}
          <Button tone="brass" disabled={busy || confirm !== "DELETE"} onClick={() => void remove()}>
            {busy ? "Deleting…" : "Delete account forever"}
          </Button>
          <Button tone="quiet" onClick={() => setOpen(false)}>
            Keep my account
          </Button>
        </Stack>
      </div>
    </div>
  );
}
