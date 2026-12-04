# Brand Sphere

B2B Marketing Intelligence Platform — Competitor radar, trends, content insights, AI content studio, and reports.

## Tech Stack

- **Frontend**: Vite + React 18 + TypeScript
- **Styling**: Tailwind CSS (design tokens from DESIGN.md)
- **Routing**: React Router v7
- **State**: Zustand (UI), TanStack Query (server state)
- **Backend**: Firebase v13 (Auth, Firestore)
- **Charts**: Recharts
- **Fonts**: Newsreader (headings), Inter (UI), JetBrains Mono (data)
- **Icons**: Material Symbols Outlined

## Getting Started

### Prerequisites

- Node.js 20+ and npm
- Firebase CLI: `npm install -g firebase-tools`

### Installation

Copy `.env.example` to `.env.local` and fill in the Firebase web app configuration from Project settings in the Firebase console. The measurement ID is optional. Set the same variables in the environment that runs the production build.

Vite embeds `VITE_` variables in the browser bundle. Keep service account keys, access tokens, and other server credentials in the relevant server or Worker secret store.

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

### Firebase Setup

1. **Enable services in Firebase Console**:
   - Authentication: Email/Password + Google
   - Create the Firestore Database
   - Initialize Storage if the app will use file uploads

2. **Deploy Firestore rules and indexes**:
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

3. **Run the Firestore security rules tests**:
```bash
npm run test:rules
```

4. **Initialize Storage, then deploy Storage rules** (only if Storage is enabled):
```bash
firebase deploy --only storage
```

### Public-news monitoring

Monitoring uses user-defined topics and competitors, with news from GDELT DOC 2.0 and a free Hacker News Search fallback when GDELT is unavailable. Hacker News is a tech-focused community index, not broad news coverage; its fallback is restricted to whole-word title matches or exact competitor-domain matches, not comment matches. Saved articles record their provider. Refreshes are on demand.

Competitors can also have LinkedIn, Instagram, and Facebook profile URLs. The authenticated Worker can retrieve public Instagram Business/Creator posts through Meta Business Discovery and public Facebook Page posts through Meta's Graph API when the app has the required access. Configure Meta credentials as Worker secrets; never put tokens in frontend environment variables or Firestore. Instagram Business Discovery requires an eligible professional account and `instagram_basic`, `instagram_manage_insights`, and `pages_read_engagement` permissions (Business Manager-granted roles may also need `ads_management` or `ads_read`). Facebook competitor posts require Page Public Content Access approval. The product shows only provider-exposed public counts (such as likes/reactions/comments/views), not reach, impressions, or private analytics. LinkedIn profile links are supported, but its Posts API requires `r_organization_social` and a role on the organization, so competitor posts are not fetched without that access.

For local social API testing, add the following to the ignored `news-worker/.dev.vars` file after completing Meta app setup:

```env
META_ACCESS_TOKEN=your_meta_user_access_token
META_IG_USER_ID=your_connected_instagram_professional_account_id
META_GRAPH_API_VERSION=v27.0
```

For production, configure these through Wrangler secrets/Worker variables rather than committing them:

```bash
npx wrangler secret put META_ACCESS_TOKEN
npx wrangler secret put META_IG_USER_ID
npx wrangler secret put META_GRAPH_API_VERSION
```

See Meta's [Instagram Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery.md/) and [Facebook Pages Posts](https://developers.facebook.com/documentation/pages-api/posts.md/) docs, plus LinkedIn's [Posts API permissions](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-11).

The browser sends Firebase ID tokens to the Cloudflare Worker in `news-worker/`. When both providers fail, the error is cached for 60 seconds and refresh controls remain disabled during that cooldown. To run the relay locally:

```bash
cd news-worker
npm install
npx wrangler dev --ip 127.0.0.1 --port 8787
```

In another terminal, set `VITE_NEWS_WORKER_URL=http://127.0.0.1:8787` in the app's ignored `.env.local` file, then start Vite with `npm run dev`. The Worker allowlists local Vite origins and verifies Firebase ID tokens against the configured Firebase project.

To deploy the relay, authenticate Wrangler with your Cloudflare account and run `npm run news:deploy` from the app root. Set `VITE_NEWS_WORKER_URL` to the deployed Worker URL in the hosting build environment and rebuild/redeploy the frontend. GDELT may rate-limit requests; the relay then tries Hacker News Search, whose tech-focused coverage is labeled in the results.

## Project Structure

```
src/
├── lib/
│   ├── firebase.ts       # Firebase initialization
│   └── utils.ts          # Utility functions
├── store/
│   └── ui.ts             # Zustand UI state
├── components/
│   ├── ui/               # Reusable UI primitives
│   ├── layout/           # AppShell, Sidebar, Topbar
│   └── charts/           # Chart components
├── features/             # Feature modules (auth, trends, etc.)
├── hooks/                # Custom React hooks
└── routes.tsx            # Route definitions
```

## Design System

The app follows the **Warm Editorial Intelligence** design system with:

- **Background**: `#F8F7F4` (warm paper)
- **Surface**: `#FFFFFF` (cards)
- **Primary**: `#2563EB` (cobalt)
- **Text**: `#17243A` (deep ink)
- **Borders**: 1px `#E5E7EB` (hairline)
- **Radius**: 6px (controls), 8px (cards)
- **No heavy shadows** — uses tonal layers instead

## Available Routes

- `/login` — Login page
- `/signup` — Sign up page
- `/onboarding` — 5-step onboarding wizard
- `/` — Overview dashboard
- `/trends` — Trend Observatory
- `/competitors` — Competitive Landscape
- `/content` — Content Intelligence
- `/studio` — AI Studio
- `/recommendations` — Growth Opportunities
- `/reports` — Reports & Analysis
- `/saved` — Research Library
- `/notifications` — Activity Alerts
- `/profile` — Business Profile
- `/settings` — Settings
- `/admin` — Admin operations unavailable in the client application

Workspace routes require an authenticated account and completed onboarding. Tracking definitions,
news articles, reports, saved research, and activity are workspace-scoped Firestore records.
Report drafts can be downloaded as Markdown or printed and saved as PDF from the browser print dialog.
Studio drafts, profile details, and user preferences are saved in the current browser.

## Security

- **Firestore Rules**: Workspace membership checks and protected user/workspace creation
- **Storage Rules**: Workspace-scoped uploads with a 10MB limit and restricted file types
- **Auth**: Email/password and Google sign-in; workspace creation and onboarding use atomic Firestore transactions protected by security rules
- **Hosting**: Security response headers configured; deploy and verify before production use

## Development Notes

See `DECISIONS.md` for implementation decisions and design ambiguities resolved during development.

## License

Private — Internal use only
