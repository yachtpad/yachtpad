import { createFileRoute } from "@tanstack/react-router";
import { SitePage } from "@/components/site";

export const Route = createFileRoute("/support")({
  component: Support,
});

function Support() {
  return (
    <SitePage>
      <h1 className="font-display text-4xl text-ink">Support</h1>
      <div className="mt-6 max-w-2xl grid gap-4 text-lg text-pretty text-muted">
        <p>To install this on a phone, open it in the browser, then add it to your home screen. On iPhone that is Share, then Add to Home Screen. On Android that is the browser menu, then Install app or Add to Home screen.</p>
        <p>It then opens full screen, like any other app, and still asks you to sign in.</p>
        <p>
          For help, email <a className="font-semibold text-tide" href="mailto:support@getyachtpad.com">support@getyachtpad.com</a>. Include the email on your account and what you were doing when it broke.
        </p>
        <p>To remove your account, open the boat list, choose Delete account, and type DELETE. Download any boat file you want to keep first.</p>
        <p>Photos of serial plates stay on the device that took them. The boat file and spreadsheet do include the words you confirmed.</p>
      </div>
    </SitePage>
  );
}