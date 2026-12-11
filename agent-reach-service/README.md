# Brand Sphere public research bridge

This is a supplementary read-only public-content integration. It does not provide
Facebook Page Public Content Access, LinkedIn company-post permissions, engagement
metrics, or image understanding. Existing official social integrations remain in use.

## Deployment

The repository's `render.yaml` defines a **Free** Docker web service. Create it with
Render's Blueprint flow from this repository. Keep a payment method off the account
if automatic paid overage is not authorized. Render free services sleep when idle;
the first request can time out while the service wakes. No keep-alive jobs are used.

After the service is healthy, configure these Cloudflare Worker secrets:

- `REACH_SERVICE_URL`: the service's HTTPS origin.
- `REACH_SERVICE_TOKEN`: the generated Render environment value with the same name.

Never store either token in source, frontend environment variables, browser storage,
or logs. `/health` checks executable availability only, not platform access.

The authenticated Worker exposes `GET /api/agent-reach` for configuration status and
`POST /api/agent-reach` for reads. The Competitors page automatically checks known
Instagram/Facebook profiles once per 24 hours **while the page is open**, after the
service is configured. Results are stored in workspace `publicResearch` documents;
errors preserve previous evidence. This is not an unattended background scheduler.

## Boundaries

- Anonymous `public-web` backend only: no copied cookies, account login or browser session.
- HTTPS Instagram, Facebook and Reddit URLs only, without credentials/query strings.
- Maximum two concurrent reads, 45-second subprocess deadline, five returned items.
- Only normalized title/text/author/date/source URL are returned; raw output is discarded.
- Platform login, verification and rate-limit responses stop the attempt.
- Empty results are not treated as proof that a business has no posts.

## Validation

From the repository root:

```sh
python -m unittest discover -s agent-reach-service -p test_server.py -v
node scripts/agent-reach.test.mjs
npm run build
```

Unit tests mock upstream retrieval. A real hosted read and an authenticated browser
check are required before calling the integration operational. On the current Windows
machine, Application Control blocked the installed `agent-reach.exe`; the policy was
not changed. The pinned runtime therefore still needs a hosted smoke test.
