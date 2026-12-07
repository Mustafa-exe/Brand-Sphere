# Brand Sphere — Project Status

## Current implementation

- Firebase Authentication gates the workspace routes; workspace-scoped records use Firestore listeners and writes.
- Trend and competitor tracking stores user-defined queries, retrieves on-demand public-news articles through the authenticated Cloudflare Worker, and keeps provider labels, publisher links, and timestamps. GDELT is primary; Hacker News Search is the free fallback when GDELT is unavailable.
- Competitors can store social profile links. The Worker supports Meta Business Discovery for eligible public Instagram professional accounts and public Facebook Page posts when the required Meta access is configured; refreshes persist visible interaction-count snapshots. LinkedIn remains a profile link unless the authenticated LinkedIn member has a role on that organization.
- Content Intelligence derives publisher counts and headline terms from stored articles. It does not report social engagement, market share, or total market demand.
- Growth Opportunities summarizes tracked topics with actual retrieved coverage. Studio creates source-linked briefing outlines, not AI-generated prose.
- Reports and saved research are workspace-scoped Firestore records. Reports export as Markdown or through the browser print dialog; refresh activity and read state are stored in the workspace alerts collection.
- Profile and user preference settings, along with Studio drafts, remain stored in the current browser.
- Administrative tenant operations are unavailable in the client.

## Production deployment

Firebase Hosting serves [Brand Sphere](https://brandspehere.tech/). The production frontend uses the deployed [Cloudflare Worker](https://brand-sphere-news.brand-sphere-news-worker.workers.dev/). Keep `VITE_NEWS_WORKER_URL` set to that endpoint in production builds.

The Instagram Business Discovery query passed in Meta Graph API Explorer. Social refresh in the hosted app requires the production Meta token in the Worker secret store and a signed-in end-to-end check. Facebook competitor posts also require Page Public Content Access. A signed-in live news refresh remains unverified.

## Validation

- `npm run build` — passed.
- `npm run test:rules` — passed (Firestore emulator).
- `npx wrangler deploy --dry-run` in `news-worker/` — passed.
- `npm run lint` — unavailable because the repository does not include an ESLint configuration.

