# Frontend verification and targeted account-flow hardening (2026-12-30)

## Scope
Both independent React apps remain in the existing consolidated repository.
No backend, provider, database, remote configuration or deployment was changed.

## Findings and changes
- User authentication and watchlist calls previously used raw fetch without a
  bounded timeout or redirect rejection. They now share accountFetch:
  normalized backend origin, explicit redirect rejection, 30-second abort,
  no-store, endpoint-specific credentials and ngrok header when needed.
- Restoring an existing bearer session formerly cleared it after any /me
  error. A 401/403 now clears it; malformed, network or transient HTTP failure
  retains the credential but disables account-watchlist activity, presents
  a retry/logout choice and never treats the account as verified.
- Guest watchlist merge formerly ignored HTTP failure. The UI validates the
  ACCOUNT response, shows unconfirmed merge, offers an explicit retry and
  records only the pending account username across refresh. Successful merge
  is idempotent by backend account-union behavior; atomic guest Redis deletion
  and account DB commit are not guaranteed. The UI does not auto-retry
  mutations or promise recovery of already-lost guest data.
- A failed server logout still clears local state but now reports that
  revocation is unconfirmed. Existing user JWT localStorage architecture is
  unchanged; no new credential is persisted. Admin bearer is still in memory.
- Watchlist GETs wait for session verification; queued mutations refuse stale
  account identity. The admin guarded mutation helper denies operations
  when its authorization adapter is absent (originally allowed). ROLE_ADMIN
  checks and actual backend authorization remain essential.
- Added isolated user auth browser fixture, separate from the existing live
  local Java/DB E2E. Admin browser suites remain unchanged.

Files: user auth.tsx, ui.tsx, App.tsx, styles.css, package.json,
tests/auth-ui.mjs; admin access.ts and tests/operations.test.mjs.

## Reproduction
With existing dependencies, from apps/user in PowerShell:

```powershell
$env:VITE_API_BASE_URL='http://127.0.0.1:59999'
$env:VITE_LIVE_FEED='off'
$env:PLAYWRIGHT_CHANNEL='msedge'
npm test
npm run typecheck
npm run build
npm run test:ui:mock
```

`test:ui:mock` makes its own fresh temporary builds (live feed off and on).
A single test file accepts FE_FIXTURE_DIST to run against another build. It intercepts all API requests, blocks external destinations
and does not require any actual Java process, database or provider. It
covers mobile market rendering, denied login, credential redirect rejection,
stalled login timeout (shortened only inside fixture), guest merge HTTP503
and explicit retry, refresh with transient /me HTTP503, account lookup
blocked until verified, definitive invalid token HTTP401 and logout HTTP503
revocation warning. It never calls a live store or provider.

## Developer evidence
Baseline: admin 20/20 and user 21/21 unit tests; both strict TypeScript
checks and production builds using isolated temporary output. Existing
three admin mock browser suites all passed in headless Edge before and
after the guarded-write fix, including denied login, in-memory token,
confirmation/review, canonical workflow, immutable prompts and mobile.
User auth fixture passed including HTTP-error cases above. See final
coordinator independent QA for release acceptance.

Nonblocking existing build warnings: TanStack use-client directives and
admin bundle >=500 KiB. No real user browser E2E was run because the
existing test requires a real Java/DB; mock results are not production
certification. User token storage redesign would require agreed backend
session architecture and is outside this patch.

## Final watchlist mode gate
Independent QA reproduced an authenticated GET returning GUEST mode and rendering a sentinel row. Fixed validation of mode, TTL and unique items for GET/mutation/merge; invalid responses are not rendered, writing/import is disabled until explicit retry; verified valid ACCOUNT retry. Final user unit 22/22; TypeScript/Vite build and expanded user mock browser passed. Independent QA rerun against index-CobwuOvl.js: GUEST and duplicate ACCOUNT response hidden, visible error and import disabled; token retained; valid explicit retry renders only correct item, 3 reads / 0 writes / 0 page errors. CI uses loopback-only build and mock browser, no production credentials. No real deployment or database test implied.
