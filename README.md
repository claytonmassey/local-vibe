# Posternia

The local business marketing planner. One repository holds the Next.js web app, the Expo app, and the shared planning rules. The founding preview is a Greater Magnolia, Texas edition. Group names, counts and rules are labeled fixtures.

Live selling stays off until a business lead approves the offer, the Stripe account and the refund terms.

## Apps

- `apps/web` — Next.js buyer site, planner, publisher workspace and `/api/v1`
- `apps/mobile` — Expo Router app for iOS and Android. It talks only to the API
- `packages/domain` — eligibility, calendar, drafts and workbook checks, with tests
- `packages/contracts` — request schemas and response types
- `packages/api-client` — typed fetch client used by the phone
- `packages/db/migrations/0001_init.sql` — PostgreSQL schema for when a database is attached

The local API stores directory records, plans, imports, editions and purchase entitlements in `apps/web/data/runtime-store.json`. That file is gitignored; `POSTLOCAL_STORE_PATH` can override its path for isolated local tests. Writes use an atomic file replacement, failed edits leave the previous data intact, and fixture version changes never reset saved records. Existing unreadable or corrupt files produce an error instead of silently being replaced.

When `DATABASE_URL` is configured, accounts, sessions and business profiles use Postgres. The remaining data still uses the preview store. On Vercel a read-only filesystem falls back to memory for the warm instance; that memory is not durable or shared across instances. Complete the remaining Postgres persistence before using a deployment for real imports, customer plans or purchases.

## Local setup

```bash
pnpm install
pnpm dev
```

The web app runs at [http://localhost:3000](http://localhost:3000).

In another terminal, point Expo at that API. A simulator on the same machine can use localhost. A physical phone needs your computer’s LAN address.

```bash
EXPO_PUBLIC_API_URL=http://localhost:3000 pnpm dev:mobile
```

```bash
pnpm test
pnpm typecheck
```

Use the repository's pinned pnpm 8.15.6 (`corepack pnpm` or `npx pnpm@8.15.6`) if your global version differs. `pnpm test` runs both the shared domain tests and the web service, export and persistence tests.

## Fixture accounts

| Who | Email | What they can do |
| --- | --- | --- |
| Sara Hale | sara@wildorchid.example | Buyer with the founding edition, a week plan and a draft |
| Alex Ruiz | alex@marketmap.example | Publisher queue, import preview, publish |
| New account | any email | Starts without the edition so you can walk test checkout |

Test checkout is not Stripe. The return page asks the server to confirm the order. A redirect alone does not unlock files. “Reset test access” on the library revokes that demo entitlement.

## Chrome group capture

Publishers and admins install the Chrome plugin from `/publisher/plugin`. Download the zip, unzip it, then load the unpacked folder in Chrome. Open a Facebook group page you can already see, extract the listing fields, review them, and send them to Posternia. New captures enter the research queue with rules still unverified. The plugin reads the current tab only. It does not sign in to Facebook or collect member posts.

## Publisher review and exports

The publisher workspace accepts an `.xlsx` file of up to 5 MB with a `Facebook Groups` worksheet. It finds the template header row, reads actual hyperlink targets, and keeps business categories separate from community/audience types. Preview the selected file before importing; blocking issues must be corrected first. Reimporting an existing group keeps its current record.

Imports are research records in the review queue. A workbook's “Verified” label never establishes permission to post. Open a record to enter the count date and provenance, assessed coverage, rule evidence, promotion status, and supported weekly windows. Restricted windows require explicit conditions. Only qualifying records with current evidence can become verified posting opportunities. Saving keeps a before/after verification log; concurrent edits return a conflict while preserving the publisher's unsaved form. Corrections have a separate resolution note and audit entry.

Publishing freezes a versioned record snapshot. Directory PDF, directory XLSX and weekly calendar PDF are generated together from that snapshot. The weekly calendar contains verified group windows, conditions, limits, timezones and direct Facebook links. Unknown, prohibited and stale rules can remain in the qualified directory but do not become calendar opportunities. Unsupported characters in the standard PDF font appear as explicit Unicode codepoint tokens with a page note; the spreadsheet keeps the original text.

Plans remain manual posting reminders. Moving a verified slot rechecks the weekday, current evidence, duplicate slots, frequency cap and entitlement; restricted moves require acknowledgment. Existing plans display a review warning if their rule evidence or saved window has changed. The printable plan uses the selected week and includes conditions, notes and group links.

## Vercel

Create a project from this repository.

- Root Directory: `apps/web`
- Include source files outside the root directory: on
- Framework: Next.js
- Install command can stay the default pnpm install from the workspace root

Set `SELLING_ENABLED` only after the business lead approves a real price. Until then leave it empty. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` when the Stripe account exists, and point the webhook at `/api/v1/stripe/webhook`. The handler checks the raw signature, ignores events that are not a completed Checkout Session, and will not grant a second entitlement for the same event.

Production handoff still needs: the owner’s Git connection, a Postgres backup and migration step, a rollback note, and the Stripe dashboard webhook. Those are blocked on account access and are separate from this preview.

## Expo EAS

`apps/mobile/eas.json` has development, preview, and production profiles. Production and preview builds talk to `https://local-vibe-one.vercel.app` and subscribe to an EAS Update channel of the same name. JavaScript changes ship with `eas update --channel production` from `apps/mobile`. A new store binary is only required when the native runtime changes, which is tied to the app version. Sign in and run `eas build --platform ios --profile production --auto-submit` from `apps/mobile` to send Posternia to App Store Connect. Native purchase buttons are intentionally absent. Buyers sign in and open an edition they already own.

Store listing, signing keys and a physical device pass are the remaining release steps.

## What this preview proves

A signed-in buyer can find the Magnolia edition, open the same account on the web, filter groups, add a verified slot, generate a draft that does not invent an offer, copy it, open the group link, and mark the task posted. Publishers can see stale, unknown, subthreshold and misleading-link cases without shipping them as suggestions.

Graphic templates and push reminders are the next milestone. Recurring billing, more geographies and agency licensing are later.
