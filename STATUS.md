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

## External setup still required

The Cloudflare Worker bundle builds, but the Worker has not been deployed. To enable news refreshes in production, deploy it with Wrangler, then configure `VITE_NEWS_WORKER_URL` in the frontend build environment. Social refresh also requires Meta API credentials and the relevant Meta app permissions/approval; live provider reads remain unverified until those are configured. See `README.md`. GDELT, Hacker News, and Meta control their own availability and rate limits.

Firebase Hosting was previously checked and returned 404; hosting deployment must be completed separately. A signed-in, end-to-end live news refresh has not yet been verified.

## Validation

- `npm run build` — passed.
- `npm run test:rules` — passed (Firestore emulator).
- `npx wrangler deploy --dry-run` in `news-worker/` — passed.
- `npm run lint` — unavailable because the repository does not include an ESLint configuration.

