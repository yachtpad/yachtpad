import { createFileRoute } from "@tanstack/react-router";
import { SitePage } from "@/components/site";

export const Route = createFileRoute("/terms")({
  component: Terms,
});

function Terms() {
  return (
    <SitePage>
      <h1 className="font-display text-4xl text-ink">Terms</h1>
      <div className="mt-6 max-w-2xl grid gap-4 text-lg text-pretty text-muted">
        <p>© 2026 Yacht Pad LLC. All rights reserved. Yacht Pad, its screens, wording, and checklist, are licensed to you for your own brokerage work. This is not a sale of the software. You may not copy the app and resell it as your own product.</p>
        <p>A Personal account is free and holds one boat, which you can open and change whenever you want. A Professional account gets one boat free, then $5 a month for each boat after that. A Brokerage account pays $5 a month for each boat on its own account and another $5 a month for each boat on a Professional account that has accepted a link. Either side can remove the link. The notes and photos you enter stay yours. You can export a boat file or delete it. The bill is shown in the app. Pay with a card through Stripe. The charge is monthly for the boats on the account at the time you pay.</p>
        <p>This app is a workbook for listing a boat. It is not a marine survey, a title search, or legal advice. You are responsible for checking titles, liens, and safety gear before a sea trial or a sale.</p>
        <p>Keep your password to yourself. The app may change as features are added. These terms are governed by the laws of the State of Texas. If you do not agree, do not create an account.</p>
      </div>
    </SitePage>
  );
}