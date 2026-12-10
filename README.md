# Shapeshift

**An input that becomes what you mean.** One text box that morphs into the right UI as you type — an event card, a checklist, a timer, a color picker, a bill splitter, a poll, a converter and more.

<p align="center">
  <img src="docs/demo.gif" alt="Typing 'dinner with priya friday 8pm on zoom' morphs the text box into an event card, then a shopping checklist" width="820">
  <br>
  <sub><a href="https://shapeshiftui.vercel.app"><b>Try it live</b></a> · <a href="docs/demo.mp4">Watch the full 60-second demo (1080p60)</a></sub>
</p>

```
dinner with priya friday 8pm on zoom   →  Event card · Friday · 8 PM · Priya · Video call
buy milk, eggs, bread and coffee       →  Shopping checklist
split 2400 between 3                   →  ₹800 each
minecraft diamond                      →  #4AEDD9
```

Intent is classified by [TypeSafe AI](https://typesafe.ai)'s **Jev** model: one call answers 14 typed questions in parallel (which card, plus signals like "is it a video call?", "is it urgent?"). Everything else — dates, amounts, units, math — is deterministic code. **Jev decides, code computes.**

<p align="center"><img src="docs/diagrams/jev-fanout.svg" alt="One Jev call answers 14 questions in parallel; a deterministic parser reads the same text for values" width="820"></p>

It works **fully offline by default** with a built-in keyword classifier, so you can run it without an account.

## Quick start

Requires [Bun](https://bun.sh) 1.2+.

```bash
bun install
cp .dev.vars.example .dev.vars   # local settings: turns on the mock latency controls
bun run db:migrate   # create the local D1 database and load the six sample estates
bun dev
```

Open http://localhost:3000 and start typing. Press <kbd>/</kbd> to see every card type. `bun dev` runs the Vite SPA and the Worker (`worker/`) together, with local D1, R2 and Queues. It needs no Cloudflare account.

### Use the online Jev model (optional)

In `.dev.vars` (copied from `.dev.vars.example` in [Quick start](#quick-start)), set `TYPESAFE_API_KEY=...` (get one at https://console.typesafe.ai/keys).

Restart `bun dev`. The latency readout in the bottom-right corner switches from `jev-offline` to `jev-1.13.0`. The key is only ever read by the Worker (`/api/intent`); it never reaches the browser. If the API is unreachable or rate-limited, Shapeshift quietly falls back to offline mode. Run `bun run db:migrate` first: paid calls are counted in D1, and without that table every request stays offline (see [Limits on paid calls](#limits-on-paid-calls)).

| Variable | Default | What it does |
| --- | --- | --- |
| `TYPESAFE_API_KEY` | _(empty)_ | Secret (`.dev.vars`, or `wrangler secret put`). Enables the online model. Empty or placeholder values keep you offline. |
| `JEV_MODEL` | `jev-1.13.0` | Pinned model version. |
| `USE_MOCK` | `false` | `true` forces the Worker offline even with a key. |
| `JEV_DAILY_LIMIT` | `2500` | Most paid Jev calls per UTC day, across everyone. `0` means none. |
| `SAVED_RETENTION_DAYS` | `90` | The daily cron deletes saved sets unused for this long. `0` keeps everything. |
| `PROXY_SECRET` | _(empty)_ | Secret, only for a proxy in front of the Worker. See [Limits on paid calls](#limits-on-paid-calls). |
| `VITE_USE_MOCK` | `false` | In `.env.local`: classify in the browser and skip `/api/intent` entirely. |
| `ESTATES_SOURCE` | `d1` | `fixtures` serves estates from the in-memory mock instead of D1. |
| `SIMULATE_LATENCY` | `false` | `true` honours the estates HUD's latency/failure headers. `.dev.vars.example` turns it on for local dev. |
| `ADMIN_TOKEN` | _(empty)_ | Secret. Bearer token for `/api/ingest`, at least 32 characters. Unset or shorter refuses every ingest request. |
| `AGENT_TOKEN` | _(empty)_ | Secret. Bearer token for `/api/agent` and the agent pages, at least 32 characters. Unset or shorter refuses every request there. |
| `AUTO_APPLY_CONFIDENCE` | `0.85` | Ingested observations this confident are applied without review. |
| `EXTRACT_MODEL` | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | Workers AI model that turns document text into observations. |

Everything except the secrets lives in `vars` in `wrangler.jsonc`.

## Card types

| Card | Try |
| --- | --- |
| Event | `lunch with rahul and anna tomorrow` |
| Reminder | `remind me to pay rent tomorrow urgent` |
| Checklist | `buy milk, eggs, bread and coffee` |
| Timer | `25 min focus` |
| Habit | `gym 3x a week` |
| Color | `#ff6b35`, `tiffany blue`, `minecraft diamond` |
| Split | `split 2400 between 3` |
| Expense | `spent 450 on uber` |
| Convert | `5 miles in km`, `72f to c` |
| Calculate | `18% of 3450` |
| Trip | `flight to goa next weekend` |
| Poll | `pizza or burgers for friday?` |
| Contact | `rahul 98200 12345 rahul@mail.com` |
| Bookmark | `https://vercel.com/blog check later` |
| Countdown | `days until christmas` |
| Time zone | `3pm pst in ist`, `what time is it in tokyo` |
| Random | `roll 2d6`, `flip a coin`, `pick one: tacos, sushi or pizza` |
| Goal | `read 12 books this year, 4 done` |
| Note | anything else |

Saved cards live in your browser (`localStorage`) until you delete them. Click one to edit it.

### Keyboard

| Key | Action |
| --- | --- |
| <kbd>Enter</kbd> | Save the card |
| <kbd>Esc</kbd> | Clear (or cancel an edit) |
| <kbd>Tab</kbd> | Keep a faint preview |
| <kbd>←</kbd> <kbd>→</kbd> | Choose between "Did you mean" chips |
| <kbd>/</kbd> | Open every card type |

URL flags: `?debug=1` shows every probability; `?demo=1&loop=1` plays a scripted demo.

## How it works

<p align="center"><img src="docs/diagrams/architecture.svg" alt="Keystroke, debounced hook, server route, Jev or offline classifier, decide, gate signals, parse, card" width="820"></p>

Raw model output flickers as you type, so a small state machine turns confidence into calm UI states. A card only changes when a challenger wins twice in a row (or is very sure), and signal badges use an on/off hysteresis band.

<p align="center"><img src="docs/diagrams/states.svg" alt="States: input, ghost preview, choose between two chips, committed card, with the thresholds between them" width="820"></p>

The diagrams are Excalidraw files — open any `docs/diagrams/*.excalidraw` at [excalidraw.com](https://excalidraw.com) to edit them.

| Path | What lives there |
| --- | --- |
| `src/components/intents/registry.ts` | **The extension point.** One entry per card type. |
| `src/lib/jev/questions.ts` | The Jev question schema |
| `src/lib/jev/mock.ts` | Offline keyword classifier (same output shape) |
| `src/lib/parse/` | One deterministic parser per card type |
| `src/lib/decide.ts`, `src/lib/signals.ts` | The calm-UI state machine |
| `src/components/shapeshift/` | Shell, chips, palette, saved list, HUD |
| `worker/` | The backend: a Hono app on Cloudflare Workers (see [Backend](#backend)) |

### Adding a card type

1. Add the key to `INTENT_KEYS` in `src/lib/jev/types.ts`.
2. Add a non-overlapping criterion to `intent` in `src/lib/jev/questions.ts`.
3. Write a parser in `src/lib/parse/` and register it in `src/lib/parse/index.ts`.
4. Write a card component in `src/components/intents/` and add a registry entry.
5. Teach the offline classifier in `src/lib/jev/mock.ts`, and add tests.

TypeScript will point at anything you missed.

## Estates composer scaffold (`/estates`)

A second sample page, built from the "One Say 壹居 Smart Composer" design: one composer with three modes (commute, budget, semantic), a ranked list that re-orders live and a detail sheet. Use it to try out animations, how components fit together and data fetching against a **mock backend with simulated latency**.

```
src/pages/EstatesPage.tsx           shows a skeleton, fetches the first ranking, hands over to the composer
worker/routes/estates.ts            GET search · GET :id detail · GET/POST saved (limited)
worker/estates/repo.ts              D1 storage (default) or the in-memory fixtures (ESTATES_SOURCE=fixtures)
src/lib/estates/server.ts           the fixtures backend and the simulated latency both repos share
src/lib/estates/rank.ts             pure ranking + finance maths (unit-tested)
src/lib/estates/client.ts           browser fetch layer + request log for the HUD
src/hooks/estates/                  useSearch (throttle, abort, out-of-order guard) · useEstateDetail (use() + Suspense)
                                    useSaved (useOptimistic, rolls back on failure) · useAutoplay (scripted demo)
src/components/estates/             EstatesComposer (state owner) → ModeTabs, ComposerCard, ResultList, DetailSheet, NetworkHud
```

The **mock api** panel (top right) shows each request as it runs and lets you switch latency between `off`, `normal` and `slow`, or make half the saves fail so you can watch the rollback. Keyboard: <kbd>↑</kbd> <kbd>↓</kbd> focus a row, <kbd>Enter</kbd> opens its menu (<kbd>Enter</kbd> again to view, <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to save), <kbd>Space</kbd> opens or closes the sheet, <kbd>Esc</kbd> stops autoplay. URL flags: `?autoplay=0`, `?hold=4`. Real data comes in through ingestion; see [Backend](#backend).

## Backend

Everything runs on Cloudflare: the SPA is served as Workers static assets, and `/api/*` goes to one Worker (`worker/index.ts`, Hono).

```
/api/intent     POST   Jev or the offline classifier (the keystroke path: fast, never fails loudly)
/api/estates    GET    ranked search · /:id detail · /saved list and toggle      → D1
/api/listings   GET    One Say listings (?deal, ?district) · /:id with the buying page  → D1
/api/agent      *      list, create, edit and hide listings (agent token)  → D1
/api/ingest     POST   upload a file, or /sql to register a query (token)        → R2 + Queue
/api/stars      GET    GitHub star count, edge-cached for an hour
```

**Authentication.** Every `/api/ingest` route, reads included, needs `Authorization: Bearer $ADMIN_TOKEN` and answers 401 otherwise. The check is middleware on the ingest router (`worker/auth.ts`), so it applies on the Worker's own URL and covers routes added there later. The other routes are public because the browser app calls them; the token is for operators and scripts and must never go into `src/` or a `VITE_*` variable.

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" -F file=@brochure.pdf http://localhost:3000/api/ingest
```

#### Agent publishing (`/agent/new`)

極速登盤: paste an owner's message (or fill the basics), check what was read, pick a title and copy, publish. Reading the message and writing the copy are plain code (`src/lib/agent/`), not a model: only what the agent wrote is used. Photos are not supported yet.

Every `/api/agent` route needs `Authorization: Bearer $AGENT_TOKEN` (a different secret from `ADMIN_TOKEN`) and fails closed. The page asks for the token and keeps it in `sessionStorage` for that tab; it must never go into `src/` or a `VITE_*` variable. One shared token means no per-agent identity: anyone holding it can edit or hide every listing. Rotate it with `wrangler secret put AGENT_TOKEN`.

```
GET   /api/agent/listings        every listing, hidden ones included
POST  /api/agent/listings        { draft, status? }   (src/lib/agent/draft.ts)
GET   /api/agent/listings/:id    { listing, draft }
PATCH /api/agent/listings/:id    { draft?, status? }  hide with { "status": "hidden" }
```

Writes need `Content-Type: application/json`, at most 32 KiB, and are limited to 30 per 60 seconds per client IP (`AGENT_LIMIT`, counted like the limits below; without the binding they answer 503). Hidden listings leave `/api/listings` and `/estate`, though a cached copy can show for up to 60 seconds.

**Try it locally:** put a token of 32+ characters (`openssl rand -hex 32`) in `.dev.vars` as `AGENT_TOKEN`, run `bun run db:migrate` and `bun dev`, then open http://localhost:3000/agent/new.

**Deploy:** apply migration 0007 **before** the code (the public listings query needs it), then set the secret:

```bash
wrangler d1 migrations apply estates --remote -c wrangler.d1.jsonc
wrangler secret put AGENT_TOKEN -c wrangler.d1.jsonc
bun run deploy:d1
```

#### Limits on paid calls

`/api/intent` is public, so the Worker limits what it can spend (`worker/intent-limit.ts`). Over a limit it answers 200 with the offline classifier and makes no upstream call, so typing keeps working. Cache hits and offline answers don't count.

- **Per client IP:** 30 paid calls per 60 seconds, through Cloudflare's [rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) (`ratelimits` in `wrangler.jsonc`). It counts separately in each Cloudflare location and is eventually consistent: a burst, or a caller spread across locations, can exceed 30. IPv6 callers are counted by /64.
- **Everyone together:** `JEV_DAILY_LIMIT` calls per UTC day, counted in D1 (`jev_usage`). This one is exact. It bounds spend, not fairness: a caller at the per-IP rate can use up 2500 in under 90 minutes, and everyone is offline until midnight UTC.
- **If the binding or D1 is missing or failing,** no paid call is made.

The route also requires `Content-Type: application/json` (415 otherwise), which stops other websites sending requests from their visitors' browsers, and refuses bodies over 16 KiB (413).

#### Saved estates

`/api/estates/saved` is public. It limits abuse but does not authenticate anyone:

- **`x-client-id` must be a UUID** (the browser generates one), for reads and writes. Missing or malformed is 400. Whoever knows an id can read and change that set.
- **Writes** need `Content-Type: application/json` and a body of at most 1 KiB, and are limited to 100 per 60 seconds per client IP (its own `SAVE_LIMIT` binding, with the same approximate counting as above). Over the limit is 429 and the UI rolls the save back. With D1 storage and no binding, writes answer 503.
- **Retention:** the daily cron deletes a set that nobody has read or changed for `SAVED_RETENTION_DAYS`. Opening the estates page counts as use (recorded at most once a day), so an active user's saves don't expire.
- **Not covered:** the limit slows one address. A caller with many addresses can still grow the table with new ids until the purge.

**Behind a proxy** (for example Vercel rewriting `/api/*` to the Worker), the Worker sees the proxy's IP, so visitors share per-IP buckets: busy periods fall back to offline, and saves get 429. To count visitors, set `wrangler secret put PROXY_SECRET` (32+ characters) and have the proxy send it as `x-proxy-secret`, replacing any client value, with the visitor's IP first in `X-Forwarded-For`. Without a matching secret the Worker ignores forwarded headers, since anyone can call its URL directly. On Vercel this takes a `request.headers` transform on the route ([rewrites docs](https://vercel.com/docs/rewrites)); this repo doesn't configure it yet.

**Ingestion.** Any source becomes text, the text becomes typed *observations*, and only observations ever change an estate (applying one, or undoing it):

```
PDF brochure ─┐
price list ───┤  Workers AI          chunk.ts           structure.ts            observations.ts
screenshot ───┼─ toMarkdown() ──▶ chunks (D1) ──▶ Workers AI JSON mode ──▶ observations (D1) ──▶ estates
external SQL ─┘  (or Hyperdrive rows)              {estate_id, field,        apply if confident,
                                                     value, confidence}      otherwise review
```

- `POST /api/ingest` (multipart `file`) stores the original in R2 and enqueues it. PDFs, CSV/XLSX, PNG/JPG and text/HTML are supported.
- `POST /api/ingest/sql` `{ name, query }` registers a read-only query against an external Postgres via Hyperdrive. A daily cron re-runs it. Uncomment `hyperdrive` in `wrangler.jsonc` first.
- The queue consumer (`worker/ingest/consumer.ts`) extracts, chunks and structures each source. Observations at or above `AUTO_APPLY_CONFIDENCE` that match a known estate are applied. The rest wait in `GET /api/ingest/observations`, where you can `assign`, `apply` or `reject` them.
- `POST /api/ingest/observations/:id/undo` puts back the value an applied observation replaced and returns it to review (`reject` it there if it was wrong). It answers 409 and changes nothing if the same field was changed later: undo the later one first. `GET /api/ingest/changes` lists every change and undo. Changes applied before migration `0009` have no recorded previous value and can't be undone. Re-running a source extracts it afresh, so with auto-apply on it can apply an undone value again.
- Every observation keeps its source and chunk, so any value on an estate can be traced back to the document it came from.

Workers AI has no local emulator. `bun dev` runs everything except extraction. Run `wrangler login` then `bun run dev:remote` to ingest locally.

**Deploy:**

```bash
wrangler queues create estates-ingest && wrangler queues create estates-ingest-dlq
wrangler r2 bucket create estates-sources
bun run deploy                 # builds, creates the D1 database on first deploy, ships
bun run db:migrate:remote      # schema and fixtures; run after every upgrade too (saved estates need it)
wrangler secret put TYPESAFE_API_KEY
openssl rand -hex 32           # generate a token and keep it in a password manager
wrangler secret put ADMIN_TOKEN # paste it; /api/ingest answers 401 until this is set
```

**Or deploy everything to Vercel (no Cloudflare account):** the same API (`worker/app.ts`) also runs as one Vercel Node.js function. `bun run build:vercel` writes `.vercel/output` (Build Output API v3): the SPA as static files, the API bundled by `vite.vercel.config.ts` into `functions/api.func`, and routing that sends `/api/*` to the function and everything else to `index.html`. `vercel.json` points Vercel at that script, so connecting the repo is all it takes.

By default the Vercel build sends `/api/*` to the Cloudflare Worker deployed with `bun run deploy:d1` (`wrangler.d1.jsonc`: API and D1 only). Visitors then share one per-IP limit unless `PROXY_SECRET` is set on both sides: run `sh scripts/set-proxy-secret.sh` once, then rebuild and redeploy. Set `API_ORIGIN=""` when building to serve the API from the Vercel function instead, as described next.

On Vercel, estates come from the in-memory fixtures (`ESTATES_SOURCE=fixtures`), saved items live in function memory (so they can reset when an instance recycles) with no write limit, and `/api/ingest` answers 503: D1, R2, Queues and Workers AI are Cloudflare-only. `ADMIN_TOKEN` is not used there. `/api/intent` always answers with the offline classifier there, even with a `TYPESAFE_API_KEY`: the limits on paid calls need Cloudflare. Optional env var: `SIMULATE_LATENCY=true` (lets the HUD's latency/failure controls act on requests; off by default).

## Development

```bash
bun run check    # typecheck + lint + tests
bun test         # parser, decision, signal and classifier tests
bun run build
```

Stack: Vite · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui · Motion · chrono-node · zod · Hono on Cloudflare Workers (D1, R2, Queues, Workers AI, Hyperdrive).

## License

[MIT](LICENSE)
