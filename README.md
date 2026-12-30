# دار — table ordering platform

Phase 0 of the restaurant platform: the monorepo, the domain schema, a seed with
real Egyptian menu content, and the customer menu rebuilt as a real screen
reading from a real API. Auth, the kitchen screen, printing, payments and
realtime are the next phases and are not in this repository yet.

The design is fixed: brand crimson `#b54c5e` on warm paper, black as a material,
every hue on one 11-step OKLCH lightness ladder, IBM Plex Sans Arabic with Plex
Sans and Plex Mono, Arabic first and RTL.

## What is here

```
apps/
  api/            NestJS + Fastify. Prisma. Serves /v1/menu and /v1/health.
  web/            Next.js App Router. The customer menu at /t/[qr].
packages/
  contracts/      Zod schemas and money helpers shared by both apps.
  tokens/         theme.css: the only place in the repo with a colour in it.
docs/
  design-plan-customer-menu.md   The written design plan for the menu screen.
  screenshots/                   The screen as rendered, at 390 and 360.
scripts/
  pglite-server.mjs   Local Postgres (PGlite over the wire protocol).
  dev.mjs             Starts database, API and web together.
```

## Run it

```bash
pnpm install
pnpm db:migrate     # applies prisma/migrations/0001_init
pnpm db:seed        # one tenant, one branch, 12 tables, 24 dishes
pnpm dev            # database + API :3001 + web :3000
```

Then open <http://localhost:3000/t/devtable12>. `devtable12` is the QR token of
the seeded table 12; the token is stored hashed, so this is a development
credential and not a real code.

`pnpm dev` runs a database in-process. If you would rather use a real Postgres,
set `DATABASE_URL` and skip `pnpm db`; nothing else changes.

## What works, and what does not

Works end to end:

- `GET /v1/menu?table=<qr>&lang=ar` returns the branch, the table and the whole
  menu with modifier groups, priced in piastres, with a branch price override and
  a sold-out flag resolved server side.
- The menu screen renders from that response: RTL, Arabic shaped correctly, no
  horizontal overflow at 360, 390 and 430, prices and table number in Plex Mono
  with Latin digits, the cart bar, the dish sheet with modifier rules enforced in
  the UI, and a cart that survives a reload in `localStorage`.
- `GET /v1/health` reports the database.

Not built, on purpose:

- **Ordering.** The cart's send button says so in words instead of faking a
  success. Submitting a round needs sessions, tickets and realtime (Phase 2).
- **Auth.** No sign-in, no sessions, no roles. The menu endpoint is public and
  read-only.
- **Kitchen, printing, payments.** Phase 2 and later.
- **Dish photos.** There is no image pipeline yet, and the screen is designed to
  be scanned, not browsed.

## The database

`apps/api/prisma/schema.prisma` is the domain model from the approved system
design: tenant, branch, user, membership, device, tax rate, category, menu item,
branch override, modifier group, modifier option, item-modifier link, station,
table, table session, order, order item, order item modifier, kitchen ticket,
ticket item, print job, payment, payment allocation, refund, discount, service
request, audit event, outbox event, shift.

Money is an integer count of minor units everywhere. Every tenant-scoped row
carries `tenant_id`, and the repository takes the scope as a required argument,
so a query without a tenant is a type error rather than a data leak.

Two invariants that the schema language cannot express live in the migration:

```sql
CREATE UNIQUE INDEX "table_session_one_open_per_table" ON "table_session" ("table_id")
  WHERE "status" IN ('OPEN', 'ACTIVE', 'BILL_REQUESTED', 'SETTLED');
CREATE UNIQUE INDEX "order_one_open_per_session" ON "order" ("session_id")
  WHERE "status" IN ('OPEN', 'LOCKED');
```

## Checks

```bash
pnpm typecheck   # three packages, strict, noUncheckedIndexedAccess
pnpm lint        # eslint 9 + typescript-eslint
pnpm test        # vitest: money, menu contracts, cart rules
pnpm format:check
```

## Decisions worth knowing

- **The API runs through `ts-node`, not `tsx`.** tsx does not emit decorator
  metadata, so Nest injects `undefined` into every constructor. If the API moves
  to SWC or a compiled build, this goes away.
- **`@dar/contracts` is published twice from one source**: `src/index.ts` for
  Next and for types, `dist/index.js` (CommonJS) for the API. That is what lets
  the API require it while Next imports the TypeScript source.
- **Local Postgres is PGlite**, Postgres compiled to WebAssembly, exposed over
  the real wire protocol. Prisma connects to it exactly as it connects to a
  server, so migrations, seeds and queries are the real thing, and the repo runs
  with no database install.
- **No colour is written outside `packages/tokens/theme.css`.** Tailwind's theme
  is wired to those variables, so `text-brand` compiles to `var(--brand)`.
