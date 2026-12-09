import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { BrandKicker } from "@/components/home-link";
import { LegalLinks, RightsLine } from "@/components/legal-links";
import { Button, Field, Screen, Stack } from "@/components/ui";
import { authClient, GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/login")({
  component: Login,
});

function Login() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) {
    return (
      <Screen>
        <p className="text-lg text-muted">Checking your account…</p>
      </Screen>
    );
  }
  if (user) return <Navigate to="/" />;
  return <LoginForm />;
}

function LoginForm() {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    if (!email.includes("@") || password.length < 8) {
      setError("Use a real email and a password of at least 8 characters.");
      return;
    }
    if (creating && name.trim().length < 2) {
      setError("Add your name. That is the name on this account.");
      return;
    }
    setBusy(true);
    const result = creating
      ? await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          callbackURL: "/",
        })
      : await authClient.signIn.email({
          email: email.trim(),
          password,
          callbackURL: "/",
        });
    setBusy(false);
    if (result.error) {
      setError(result.error.message || (creating ? "Could not create that account." : "Email or password did not match."));
    }
  }

  return (
    <Screen>
      <BrandKicker />
      <h1 className="mt-2 font-display text-4xl leading-tight text-ink">
        {creating ? "Create your account" : "Sign in"}
      </h1>
      <p className="mt-3 text-lg text-pretty text-muted">
        {creating
          ? "Name, email, and a password. Your boats stay on this account."
          : "Use the email and password for your account."}
      </p>
      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Stack>
          {creating ? (
            <Field label="Your name" value={name} autoComplete="name" placeholder="Alex Rivera" onChange={(event) => setName(event.target.value)} />
          ) : null}
          <Field
            label="Email"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="you@email.com"
            onChange={(event) => setEmail(event.target.value)}
          />
          <Field
            label="Password"
            type="password"
            value={password}
            autoComplete={creating ? "new-password" : "current-password"}
            placeholder="At least 8 characters"
            onChange={(event) => setPassword(event.target.value)}
          />
          {error ? <p className="text-base text-brass">{error}</p> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Please wait…" : creating ? "Create account" : "Sign in"}
          </Button>
          <button
            type="button"
            className="min-h-11 text-base font-semibold text-tide"
            onClick={() => {
              setCreating((value) => !value);
              setError("");
            }}
          >
            {creating ? "I already have an account" : "New to Yacht Pad? Create your account"}
          </button>
        </Stack>
      </form>
      <div className="my-6 flex items-center gap-3 text-sm font-semibold text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
      <Stack>
        {GROK_PROVIDERS.map((provider) => (
          <Button key={provider.providerId} tone="quiet" onClick={() => signIn(provider.providerId, { callbackURL: "/" })}>
            Continue with {provider.label}
          </Button>
        ))}
      </Stack>
      <LegalLinks />
      <RightsLine />
    </Screen>
  );
}
