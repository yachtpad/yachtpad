# Yacht Pad

Public site (getyachtpad.com) is currently a static "Coming soon." holding page. Nothing else is served.

**The full app lives on the `backup/pre-holding-page` branch** (commit `2b477244babee2b71e08a76d88be292bca691635` is the exact pre-holding `main`). To relaunch, restore that branch's contents to `main` (and restore `vercel.json`'s build settings).

Holding page contents: `public/index.html`, `public/yacht-bg.jpg`, `public/favicon.svg`; `vercel.json` serves everything from `public` (no build, no install, no database migrations) and rewrites every path to `/index.html`.

## Convention: traffic tracking
Vercel Web Analytics must stay enabled on every deployment (the `/_vercel/insights/script.js` tag is in `public/index.html`). Any new site/project under Tim's Vercel account gets Web Analytics enabled at creation time.
