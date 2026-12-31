# دار — table ordering platform

Phase 0 plus the core loop: the menu, the order endpoint, the kitchen screen, and
the realtime that connects them. A guest scans the code on the table, sends a
round from their phone, and a ticket appears on the kitchen screen with the table
number and the age, turns loud when it goes late, and is bumped when the food is
up.

The design is fixed: brand crimson `#b54c5e` on warm paper, black as a material,
every hue on one 11-step OKLCH lightness ladder, IBM Plex Sans Arabic with Plex
Sans and Plex Mono, Arabic first and RTL.

## What is here

```
apps/
  api/            NestJS + Fastify. Menu, sessions, orders, kitchen, tables,
                  availability, the print queue.
  web/            Next.js App Router. The customer menu at /t/[qr],
                  the kitchen screen at /kds/[station].
  print-agent/    Node. Claims print jobs and drives an ESC/POS printer.
packages/
  contracts/      Zod schemas, money helpers, ticket escalation rules.
  tokens/         theme.css: the only place in the repo with a colour in it.
docs/
  design-plan-customer-menu.md    The written design plan for the menu screen.
  design-plan-kitchen-screen.md   The written design plan for the kitchen screen.
scripts/
  pglite-server.mjs   Local Postgres (PGlite over the wire protocol).
  dev.mjs             Starts database, API and web together.
```

## Run it

```bash
pnpm install
pnpm db:migrate     # 0001_init, then 0002_ordering
pnpm db:seed        # one tenant, one branch, 12 tables, 24 dishes
pnpm dev            # database + API :3001 + web :3000
```

Then:

- **Menu**: <http://localhost:3000/t/devtable12> — table 12, QR token `devtable12`.
- **Kitchen**: <http://localhost:3000/kds> — pick a station. The seeded stations
  are مشويات, مقلي, مشروبات, حلويات.

`pnpm dev` runs a database in-process. If you would rather use a real Postgres,
set `DATABASE_URL` and skip `pnpm db`; nothing else changes.

## The print agent

The agent runs inside the restaurant, because the cloud cannot reach a printer
(design 7.1). It polls the queue, claims one job, renders ESC/POS, sends it, and
reports what happened.

```bash
# a real network printer, ESC/POS on port 9100
PRINTER_HOST=192.168.1.50 pnpm --filter @dar/print-agent start

# no hardware: write the exact bytes to a file instead
DRY_RUN_DIR=/tmp/paper pnpm --filter @dar/print-agent start -- --once
```

Two scripts, because ESC/POS cannot shape Arabic:

- `PRINT_SCRIPT=arabic` renders the ticket to a 1-bit bitmap and sends it as an
  ESC/POS raster (`GS v 0`): the table number big, the round, each dish with its
  quantity, the note in bold, in Arabic, shaped properly. This is the one to use
  in an Egyptian kitchen. It needs `@napi-rs/canvas` and an Arabic font on the
  machine (`PRINT_FONT`, defaulting to Noto Sans Arabic).
- `PRINT_SCRIPT=latin` prints the Latin dish name in plain text, which any
  ESC/POS printer renders. An Arabic note prints as `NOTE IN ARABIC - SEE THE
  SCREEN`, so the ticket stays honest about what it cannot say.

Neither path degrades silently. If the font will not load, or the render comes
out blank, the job fails with the reason on it and stays visible in the queue,
rather than sending a ticket the kitchen would misread. A dry run writes the
bytes as `.bin` and the same image as `.png`, which is how the raster is checked
by eye.

## The core loop

1. The phone opens the menu, and resolves its table into a session
   (`POST /v1/sessions/resolve`). The session token it gets is scoped to that one
   session for four hours.
2. The cart is sent as a round (`POST /v1/sessions/{id}/orders`). The body
   carries dish ids, quantities, notes and chosen option ids — never a price.
3. The server prices the round from the menu, enforces the modifier rules, and
   writes the order, its lines, its modifiers, one kitchen ticket per station and
   the outbox rows **in one transaction**. Then it publishes.
4. The outbox worker publishes to the event stream, and the kitchen screen reads
   the new tickets. A ticket that ages past its target turns pale crimson; at one
   and a half times its target it becomes a black block and the screen beeps
   every 30 seconds until it is bumped.
5. Bumping clears the ticket. The table's display status moves with the items:
   `SEATED` → `ORDERED` → `EATING`.

## Endpoints this phase adds

| Method | Path                                                  | Notes                                                                  |
| ------ | ----------------------------------------------------- | ---------------------------------------------------------------------- |
| POST   | `/v1/sessions/resolve`                                | QR token → session + session token. Reuses the table's open session.   |
| POST   | `/v1/sessions/{id}/orders`                            | Submit a round. `Idempotency-Key` required. 201 with the priced round. |
| GET    | `/v1/kitchen/stations`                                | Stations and their open ticket counts.                                 |
| GET    | `/v1/kitchen/tickets?station=`                        | Live tickets for a station, with `placedAt` and the ticket's target.   |
| GET    | `/v1/kitchen/stream?station=`                         | Server-sent events. `Last-Event-ID` replays what a reconnect missed.   |
| POST   | `/v1/kitchen/tickets/{id}/start` · `/ready` · `/bump` | Ticket transitions.                                                    |
| POST   | `/v1/kitchen/tickets/{id}/items/{itemId}`             | `{ "status": "STARTED" \| "READY" }`.                                  |
| GET    | `/v1/tables`                                          | The floor, with the derived display status.                            |

Kitchen and floor routes need the device token in `x-device-token` (or `?token=`
on the stream, because `EventSource` cannot set headers). The customer's order
route needs the session token from resolve.

## Decisions worth knowing

- **Menu prices include VAT.** The guest pays what the menu says, and the VAT
  inside that amount is recorded on the order (`tax_included`) rather than added
  at the end. The design lists a tax field without saying which side of the price
  it sits on; an Egyptian menu prints consumer prices inclusive.
- **The first round of a QR session can need staff confirmation** (design
  decision 5). That is a real per-branch switch, `branch.auto_confirm_orders`,
  default off. The seed turns it **on** for the development branch, because this
  phase has no waiter app to confirm with; with it off, the round is written as
  `PLACED` with no ticket until staff confirm.
- **Realtime is server-sent events, not Socket.IO.** One-way push is all a kitchen
  screen needs, and it needs no extra dependency or Redis. An event is an
  _invalidation signal_: it says which ticket changed, and the screen re-reads the
  list. A dropped or duplicated event can therefore never leave a ticket on the
  screen that does not exist. If the stream fails the screen polls every 5
  seconds and says so in the header.
- **The kitchen screen is a route in `apps/web`, not its own app.** The design
  wants a separate deployable (`apps/kds`); this phase builds the same screen on
  the same Next stack with its own full-screen shell, which keeps one build until
  the device story (per-device tokens, kiosk packaging) lands.
- **The late ticket is a black block, not a red one**, because the brand already
  owns red. Aging is a pale crimson step.
- **No colour is written outside `packages/tokens/theme.css`.**
- **The API runs through `ts-node`**, because tsx does not emit decorator
  metadata and Nest would inject `undefined`.
- **`@dar/contracts` is published twice from one source**: `src/index.ts` for Next
  and types, `dist/index.js` (CommonJS) for the API.
- **Local Postgres is PGlite**, exposed over the real wire protocol. Two things
  that need to be true for Prisma against it: `?pgbouncer=true` in `DATABASE_URL`
  (PGlite rejects reused prepared statement names) and no second pooled
  connection requested from inside an interactive transaction.

## Checks

```bash
pnpm typecheck   # three packages, strict, noUncheckedIndexedAccess
pnpm lint        # eslint 9 + typescript-eslint
pnpm test        # vitest: money, contracts, cart, pricing, modifier rules, tickets
pnpm format:check
```

The order endpoint's tests cover the parts that cost money when they are wrong:
pricing from the menu, a branch price override, a repeated option id, a required
group left empty, a group below its minimum, a group over its maximum, a second
choice in a single-choice group, an option from another dish, a sold-out dish, a
sold-out option, and the VAT split. The service tests cover idempotent replay, a
closed bill, and a round waiting for confirmation.

## What is not built yet

- **Staff auth.** Staff routes use one device token, not per-device registration
  with a manager issuing tokens (design 4.3). There is no waiter app, so the
  confirmation step exists in the API but has no screen.
- **A physical printer.** The Arabic ticket is rendered and rasterised for real,
  and the byte stream is asserted by tests and inspected as an image. What has
  never happened is paper coming out of a machine, because there is no printer
  here. Line width is fixed at 576 dots (80mm at 203dpi); 58mm paper would need
  the width passed in.
- **Payments, bills, splits, shifts.** Phase 4.
- **Void with reason and serve.** Phase 3. Sold out is built: the kitchen screen
  toggles it at `/kds/[station]/items`, with ten seconds to undo, and the order
  endpoint refuses a dish that is off.
- **Offline queue.** The screen keeps its last known state and says when it is
  reconnecting, but bumps made offline are not queued yet.
