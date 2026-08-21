# [gatezero]

> **$ gatezero --help** → a complete event-discovery + ticketing marketplace for India (and beyond), styled as a living terminal.

Find your next experience. gatezero lets **customers** discover events and buy QR tickets, **organizers** build verified public profiles and run their whole operation, **promoters** earn commissions on tracked links, **check-in staff** scan guests with a camera or offline, and **admins** moderate and control the platform — all inside one dark, phosphor-green, monospaced interface.

**Design system:** Terminal CLI aesthetic — `JetBrains Mono` everywhere, zero border radius, `[ BRACKETED ]` buttons with inverted-video hover, `[OK]` / `[ERR]` status chips, ASCII-art event posters generated procedurally from each event's slug (zero image payloads, instant on slow networks), a blinking block cursor, subtle CRT scanlines, and raw progress-bar data viz instead of charts.

---

## What's inside

| Area | Highlights |
| --- | --- |
| **Public site** | Homepage (hero search, trending, categories, nearby via geolocation consent, featured organizers, cities, trust section, newsletter), full discovery with shareable URL filters (grid / list / ASCII map views), event detail pages, category/city pages, blog, legal pages, support intake |
| **Auth** | Email+password, signup with OTP (sandbox shows the code), 2FA-ready login flow, Indian phone validation, role-gated sessions, middleware route protection, rate limiting, account deletion |
| **Commerce** | 20 ticket kinds (early-bird, phases, VIP, couple, group, student, female-only, tables, invite/password/hidden, donation, add-ons…), access codes, promo/affiliate codes, fee+GST breakdown (platform 5% / payment 2% / GST 18% — tunable live in admin), inventory locking with 10-minute expiry, idempotency keys, duplicate-payment prevention, failure recovery with retry |
| **Checkout & tickets** | 3-step distraction-free checkout (tickets → attendees + organizer questions → payment), UPI/card/wallet/netbanking sandbox (simulate failures with a UPI id containing “fail”), HMAC-signed QR tickets (forgeries rejected), PDF/print download, .ics calendar export, ticket transfer with QR invalidation |
| **Customer account** | Upcoming/past events, tickets with QRs, order history with receipts, refund requests, saved events, followed organizers, notifications, preferences, support tickets, delete account |
| **Organizer console** (`/org`) | 8-step onboarding wizard (PAN/GST/bank KYC with “why we ask” explainers), 8-step event builder with live ASCII poster preview, dashboard with gross/net sales, sales-by-day/tier, traffic sources, refund approvals, attendee list + CSV export, comp tickets, promo codes, team management, affiliates, settlements + GST invoices, pause/unpublish/cancel-with-auto-refunds, duplicate event |
| **Promoter dashboard** | Apply, tracked links & codes, attributed sales, commission ledger, payout history, performance CSV |
| **Check-in app** | Camera QR scanning (jsQR), manual search (name/email/phone/ticket id), duplicate warnings, undo, live counts, staff activity log, offline queue that syncs on reconnect |
| **Admin console** (`/admin`) | Platform KPIs, event moderation (approve/reject/request-changes/feature/suspend), organizer KYC queue, company verification, user management, orders/payments/refunds/settlements (with holds), promoter approvals, ads/banners, support queue with replies, blog editor, audit log, fee/commission settings, announcements, platform coupons, CSV exports |
| **Trust & safety** | Organizer verification, moderation queue, report event/organizer, rate limiting, audit trail on every admin action, signed tickets, no card storage, terms/privacy/refund/safety policy pages |
| **SEO** | `/events`, `/events/mumbai`, `/events/music`, `/event/:slug`, `/organizer/:slug` (+ city/category/blog pages), dynamic metadata, sitemap.xml, robots.txt |

## Demo content

Seeded with 26 events across Mumbai, Delhi, Bengaluru, Goa, Pune, Hyderabad, Chennai, Kolkata, Ahmedabad and Dubai (incl. a secret-location invite-only warehouse party, a free RSVP gallery night, an AED-priced desert festival, drafts, pending and rejected listings), 11 organizers, ~150 orders with check-ins, commissions, settlements, support tickets and ads — so **every dashboard is demonstrable out of the box**.

### Demo logins (password for all: `gatezero123`)

| Role | Email |
| --- | --- |
| Customer | `customer@gatezero.dev` |
| Organizer (SubZero Collective) | `organizer@gatezero.dev` |
| Team member | `team@gatezero.dev` |
| Promoter | `promoter@gatezero.dev` |
| Check-in staff | `checkin@gatezero.dev` |
| Admin | `admin@gatezero.dev` |
| Super admin | `root@gatezero.dev` |

A one-click demo login grid is also on the login page.

---

## Quick start

```bash
# 1. install
npm install

# 2. environment (copy and adjust)
cp .env.example .env

# 3. database — Prisma 7, engine-free, no native binary downloads
npx prisma generate
npx prisma db push

# NOTE for sandboxed/offline environments that cannot reach
# binaries.prisma.sh: set this before db push (included shim):
#   export PRISMA_SCHEMA_ENGINE_BINARY="$PWD/scripts/schema-engine-shim.mjs"

# 4. seed demo data (also run `npm run db:reset` to wipe + reseed)
npm run db:seed

# 5. run
npm run dev          # http://localhost:3000
```

Production:

```bash
npm run build && npm run start
```

## Environment variables

See `.env.example` for the full annotated list. The essentials:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite file path locally (`file:./prisma/dev.db`); Postgres URL in production |
| `SESSION_SECRET` / `TICKET_SECRET` | 32+ random bytes (`openssl rand -base64 32`). Ticket QR codes are HMAC-signed with `TICKET_SECRET` |
| `NEXT_PUBLIC_APP_URL` | Canonical URL (sitemap, OG, shares) |
| `DEMO_MODE` | `true` shows OTP codes in the UI and logs outbound notifications; set `false` in production |
| `PAYMENT_GATEWAY` | `sandbox` (built-in simulator) or `razorpay` / `stripe` — see integration points below |
| `RESEND_API_KEY`, `TWILIO_*` | Email / SMS / WhatsApp providers (optional; notifications queue in-app regardless) |
| `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `SENTRY_DSN` | Analytics / error monitoring hooks |

## Payment gateways

The checkout calls `POST /api/orders` (validates, locks inventory, computes fees+GST) then `POST /api/payments/simulate` (sandbox simulator with realistic latency, failure simulation, retry recovery and duplicate prevention). To go live:

- **Razorpay (India):** create an order via the Orders API in `/api/orders`, render the Razorpay checkout SDK with `RAZORPAY_KEY_ID`, verify the webhook signature with `RAZORPAY_KEY_SECRET` in a new `/api/payments/razorpay/webhook` route, then call the same internal minting logic (extract it from `simulate/route.ts`).
- **Stripe (international):** create a PaymentIntent with the order's currency/amount, confirm with `STRIPE_PUBLISHABLE_KEY`, verify via `stripe.webhooks.constructEvent` with `STRIPE_SECRET_KEY`.

Both paths converge on the existing transaction that flips inventory, mints signed QR tickets and credits affiliates.

## Architecture notes

```
src/
  app/            Next.js App Router (site + /org /admin /promoter /checkin /account dashboards, API routes)
  components/     reusable UI (terminal design system), feature components, dashboards
  lib/            auth, permissions matrix, fee engine, QR signing, ASCII art engine, queries, filters
  generated/prisma   generated Prisma 7 client (engine-free, libsql adapter)
prisma/           schema (30+ models), seed
scripts/          schema-engine-shim.mjs (WASM schema engine for offline environments)
```

- **Database:** Prisma 7 + SQLite via libsql driver adapter locally (zero native binaries — works fully offline); swap `DATABASE_URL` + the adapter (`PrismaPg` / `PrismaNeon`) for Postgres in production, same models.
- **Money:** all amounts stored as integer **paise**; formatted per currency (INR/AED supported in seed).
- **Permissions:** a single matrix in `src/lib/permissions.ts`; coarse checks in `src/middleware.ts`, fine-grained re-checks in every page/API.
- **Tickets:** each QR payload is `GZ1.<id>.<HMAC>` — check-in verifies the signature, and the `VALID → USED` flip is atomic, so duplicate scans are impossible.
- **Fees/taxes:** one engine (`src/lib/fees.ts`), rates live-editable in the admin settings (no redeploy).
- **Artwork:** deterministic ASCII posters from `src/lib/ascii.ts` — no CDN needed; organizers can later upload real art to cloud storage (upload endpoints stubbed for S3/GCS).
- **Accessibility:** AA-contrast phosphor palette, visible focus rings, semantic landmarks, `aria-*` labels, skip links, keyboard-navigable modals, reduced-motion-friendly animations.

## Deployment

- **Vercel:** `npm run build`; set env vars; database on Neon/Turso + `DATABASE_URL` (run `npx prisma db push` + `npm run db:seed` against it first). Cron a settlement job or trigger `/api/admin` settle actions from the panel.
- **Docker/any host:** `npm run build && npm start` behind a reverse proxy; SQLite file must live on a persistent volume, or use Postgres.
- The dev server binds `0.0.0.0` so preview/sandbox environments proxy correctly.

## Known demo-mode boundaries

- Payments run in sandbox simulation (no real charges); OTP codes are displayed in the UI; outbound email/SMS/WhatsApp are logged server-side.
- The “map view” is a real data-plotted ASCII map (offline, no API keys); swap in Leaflet/Mapbox for tile imagery.
- Uploaded artwork/videos: the design uses generated ASCII art; storage integration points are documented in the event builder.
