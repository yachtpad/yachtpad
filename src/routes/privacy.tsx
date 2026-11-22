import { createFileRoute } from "@tanstack/react-router";
import { SitePage } from "@/components/site";

export const Route = createFileRoute("/privacy")({
  component: Privacy,
});

function Privacy() {
  return (
    <SitePage>
      <h1 className="font-display text-4xl text-ink">Privacy</h1>
      <div className="mt-6 max-w-2xl grid gap-4 text-lg text-pretty text-muted">
        <p>Yacht Pad LLC publishes this app. This is the privacy policy, including the version installed on a phone’s home screen or from an app store.</p>
        <p>We keep your name, email, and a scrambled password so you can sign in. If you use Google or X, we receive the name and email that service shares. We do not receive that service’s password.</p>
        <p>We keep the boat profiles you save: owner and captain names and contact details, mailing addresses, hull numbers, papers, inspection notes, motors, helm stations, and sea-trial notes.</p>
        <p>Photos of stickers and hull numbers stay on the phone or computer that took them. They are not uploaded with the profile.</p>
        <p>We use this information to run your account and show you your boats. We do not sell it. We do not use it for ads. A Personal account and a Professional account stay private. A Brokerage account can see and edit a Professional's boats only after that Professional accepts the link. Either side can remove the link.</p>
        <p>The app is not for children under 13, and we do not knowingly keep their information.</p>
        <p>Your boats stay until you delete them, or until you delete the account. Deleting the account, from the boat list, removes your name, email, password, and every boat on that account. Download a boat file first if you want a copy.</p>
        <p>
          Questions: <a className="font-semibold text-tide" href="mailto:support@getyachtpad.com">support@getyachtpad.com</a>.
        </p>
      </div>
    </SitePage>
  );
}