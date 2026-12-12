## Project convention: traffic tracking (Tim's standing rule)
- Vercel Web Analytics must stay enabled on every deployment of this project, and the `<script defer src="/_vercel/insights/script.js"></script>` tag must stay in the page.
- Any new site/project created under Tim's Vercel account gets Web Analytics enabled at creation time.

## Current state
- `main` is a static "Coming soon." holding page. The full app is preserved on branch `backup/pre-holding-page`.
- Do NOT run the old app's `npm run build` against production: it runs `db:migrate` against the prod database.
