import { Link } from "@tanstack/react-router";
import { HomeLink } from "@/components/home-link";
import { SitePage } from "@/components/site";
import { PLANS } from "@/lib/plans";

const STEPS = [
  { title: "The boat and the people", say: "Owner, captain, contact details, and the hull itself." },
  { title: "Papers", say: "Hull and engine titles, vessel documentation, warranty, and service records." },
  { title: "Walk around", say: "Hull, deck, upholstery, and what you want on record." },
  { title: "Motors, helms, and gear", say: "Inboards, outboards, jet drives, multiple stations, and the electronics." },
  { title: "Safety", say: "Life jackets, flares, extinguishers, and the rest of the required gear." },
  { title: "Dock check", say: "A pre-sea-trial list so nothing is missed before you leave the slip." },
  { title: "Sea trial", say: "Notes on how the boat runs, steers, and handles under way." },
];

export function Marketing() {
  return (
    <SitePage>
      <section className="max-w-3xl">
        <HomeLink className="text-sm font-semibold text-tide">Yacht Pad LLC</HomeLink>
        <h1 className="mt-2 font-display text-5xl leading-tight text-ink sm:text-6xl">
          Your boat's file, ready when you need it.
        </h1>
        <p className="mt-5 text-xl text-pretty text-muted">
          Yacht Pad is an everyday checklist for owners, captains, and brokers. Keep the serial numbers, papers, safety gear, and sea-trial notes in one profile you can export.
        </p>
        <p className="mt-4 font-display text-xl text-ink">
          Serials, papers, safety gear, sea trials. One export.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/login" className="inline-flex min-h-14 items-center rounded-full bg-accent px-6 text-lg font-semibold text-ink hover:bg-tide hover:text-paper">
            Open the app
          </Link>
          <a href="#how" className="inline-flex min-h-14 items-center rounded-full border border-line bg-card px-6 text-lg font-semibold text-ink hover:bg-paper-deep">
            See the walkthrough
          </a>
        </div>
      </section>

      <section id="how" className="mt-16">
        <h2 className="font-display text-3xl text-ink">From the first look to the sea trial</h2>
        <p className="mt-3 max-w-2xl text-lg text-muted">
          The same steps every time, for your own boat or a listing. A child could follow them. Each boat keeps its own profile, and you can export that profile as a file.
        </p>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-line bg-card p-5">
              <p className="text-sm font-semibold text-tide">Step {index + 1}</p>
              <h3 className="mt-1 font-display text-xl text-ink">{step.title}</h3>
              <p className="mt-1 text-base text-muted">{step.say}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16">
        <h2 className="font-display text-3xl text-ink">Accounts</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {PLANS.map((item) => (
            <div
              key={item.id}
              className={
                item.id === "professional"
                  ? "rounded-2xl border border-accent bg-card p-5"
                  : "rounded-2xl border border-line bg-card p-5"
              }
            >
              {item.id === "professional" ? (
                <p className="mb-3 inline-flex rounded-full bg-paper-deep px-3 py-1 text-xs font-semibold text-ink">Recommended</p>
              ) : null}
              <h3 className="font-display text-2xl text-ink">{item.title}</h3>
              <p className="mt-2 font-display text-2xl text-ink">{item.price}</p>
              <p className="mt-2 text-base text-muted">{item.say}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">Pay monthly or yearly with a card. Free never asks for one.</p>
      </section>

      <section className="mt-16 rounded-2xl border border-line bg-card p-6">
        <h2 className="font-display text-3xl text-ink">Built for the boat</h2>
        <ul className="mt-4 grid gap-2 text-lg text-muted sm:grid-cols-2">
          <li>Multiple engines and helm stations</li>
          <li>Photo of a serial plate into the profile</li>
          <li>Safety checklist and pre-sea-trial list</li>
          <li>Document checklist for titles and papers</li>
          <li>Owner and captain contact fields</li>
          <li>Export a boat file you can share</li>
        </ul>
      </section>

      <section className="mt-16">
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
