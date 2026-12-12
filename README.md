# Financial frontend

One repository containing both existing React applications:

- `apps/user`: public financial terminal (source `23b88f2`).
- `apps/admin`: administration dashboard (source `6fe4b24`).

Application source code, API clients, tests and dependency lockfiles are preserved unchanged. Each app remains an independent Vite build, with its own configuration and dependency installation. This is a repository consolidation; both apps can be deployed independently.

## Setup

Use Node 24, npm and pnpm 11.25.0.

```sh
cd apps/admin
npm ci
cd ../user
pnpm install --frozen-lockfile
cd ../..
```

Copy each app's `.env.example` to its own `.env.local` and configure the existing backend origin. Local private configuration was preserved during migration; it is never committed.

## Run

From the repository root:

```sh
pnpm dev:user   # http://127.0.0.1:5173
pnpm dev:admin  # http://127.0.0.1:5174 (second terminal)
pnpm test
pnpm typecheck
pnpm build
```

Use separate origins for the two applications. The backend CORS allowlist must include the origins actually used. Admin signs in with an account provisioned in the backend database. Keep passwords and the JWT signing key out of Vite variables.

Production outputs are `apps/user/dist` and `apps/admin/dist`. Set the hosting root to the appropriate app folder; hosting previously configured at the repository root must be updated. This migration does not deploy either application.

## Admin integration

The dashboard reads username, email and authorities from the user object returned by `POST /api/auth/login`. Only token-only responses from older servers require `GET /api/auth/me` after login. Admin system controls include the typed runtime status, catalog maintenance and a link to the backend Swagger UI. Review and confirm catalog changes in the dashboard.

## Verification and history

The original admin history is retained. User import records the source commit using Git subtree metadata. CI runs each app's own tests and builds. Browser tests use intercepted fixture responses and do not certify production backend data. See each app's README and docs for its existing features and limitations.

Migration checks on 2026-11-20: both production builds passed, admin unit tests 11/11 and user unit tests 10/10 passed, and all three admin browser fixture suites passed from their new directories. No application source logic was changed. User browser tests against a real Java backend were not rerun as part of this repository migration. Existing local Git branches were backed up in ignored `.local-backup/*.bundle` files before removing the old folders.

## Hosted sites (2026-11-20)

- User: https://he-thong-tai-chinh-user.vercel.app
- Admin: https://he-thong-tai-chinh-admin.vercel.app
- Backend origin: https://hardened-taekwondo-likewise.ngrok-free.dev

Both Vercel projects belong to CEMENT_CODERS and track this repository's main branch, with roots apps/user and apps/admin respectively. VITE_API_BASE_URL is configured on Vercel for Production and Preview. Local development configuration remains separate. Admin users sign in with a username and password. The backend issues a 24-hour JWT that the dashboard holds in memory. Signing out revokes the current token through Java.

Verification: backend build 4ea75d1 returned health/live and database UP; the read-only user smoke suite passed 38 routes / 60 requests with no model calls or business writes. CORS preflights passed for both production origins, including admin authorization/content-type headers. The deployed user site's market table and FPT financial detail displayed real backend records. Admin login rendered with the correct remote backend URL; an authenticated admin browser session was not exercised in this deployment check.

The sites require the Linux backend, database and ngrok tunnel to remain online. If the backend origin changes, update VITE_API_BASE_URL in both Vercel projects and redeploy. Preview URLs were not separately smoke-tested.
