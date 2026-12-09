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
        <p>For help, use the contact details below. Include the email on your account and what you were doing when it broke.</p>
        <p>To remove your account, open the boat list, choose Delete account, and type DELETE. Download any boat file you want to keep first.</p>
        <p>Photos of serial plates stay on the device that took them. The boat file and spreadsheet do include the words you confirmed.</p>
      </div>
      <section id="contact" className="mt-12 max-w-2xl">
        <h2 className="font-display text-3xl text-ink">Contact</h2>
        <p className="mt-3 text-lg text-muted">
          Yacht Pad LLC publishes this app. For help or questions, email{" "}
          <a className="font-semibold text-tide" href="mailto:support@getyachtpad.com">support@getyachtpad.com</a>.
        </p>
        <p className="mt-3 text-lg text-muted">
          Phone: <a className="font-semibold text-tide" href="tel:+18669224869">(866) 922-4869</a>
        </p>
        <address className="mt-3 text-lg not-italic text-muted">
          c/o United States Corporation Agents, Inc.
          <br />
          10601 Clarence Dr, Suite 250
          <br />
          Frisco, TX 75033
        </address>
      </section>
    </SitePage>
  );
}
