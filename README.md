# HubSpot integration demo: Next.js + TypeScript

A multi-step quote request form that syncs to HubSpot **without duplicates**, and a signed **HubSpot webhook** that reports back to the app.

Built by [Vykora](https://vykora.com) as a reference implementation. It rebuilds and improves a production integration we delivered in 2025 for a US accounting firm.

> 🇦🇷 Versión en castellano: [README.es.md](README.es.md)

**What it shows**

| Concern | How it's handled |
| --- | --- |
| Multi-step form | Each step validates with Zod. State persists to `sessionStorage` at every step, so a refresh loses nothing. HubSpot is called **once, on confirmation**. |
| Contact | Upserted by **email**: the same person always maps to one contact. |
| Deal | One submission = one deal, even with double clicks, retries or a lagging search index. Uses a **client-generated idempotency key** stored in a **unique HubSpot property**. |
| Company | Found by **domain**, else created through a unique domain key. Personal domains (gmail, outlook…) never become companies. |
| Associations | Contact ↔ Deal ↔ Company through default associations, safe to repeat. |
| HubSpot → App | Webhook with **v3 signature verification**, replay window and **dedupe by `eventId`**. |
| Abuse | **Cloudflare Turnstile** verified server-side, plus a **rate limit per IP** (salted hash, retries count once). Bots never reach HubSpot. |
| Resilience | Typed client with retries and backoff for `429`/`423`/`5xx`, honouring `Retry-After`. Errors are typed; HubSpot internals never reach the browser. |

Stack: Next.js 16 (App Router, Server Functions), React 19, TypeScript, Tailwind 4, React Hook Form, Zod 4, Zustand, Supabase (optional), Vitest, Vercel.

---

## Architecture

```mermaid
sequenceDiagram
  participant B as Browser (form)
  participant S as Next.js server
  participant H as HubSpot
  participant D as Supabase

  B->>B: steps 1–3, saved to sessionStorage<br/>submissionId = crypto.randomUUID()
  B->>S: submitRequest({submissionId, ...}) on confirm
  S->>S: re-validate with Zod
  S->>D: log attempt (keyed by submissionId)
  par
    S->>H: upsert contact (idProperty=email)
  and
    S->>H: search company by domain → else upsert by demo_domain_key
  end
  S->>H: search deal by demo_submission_id → else upsert by it
  S->>H: PUT default associations (deal↔contact, deal↔company, contact↔company)
  S->>D: mark synced (HubSpot ids)
  Note over H: sales moves the deal to another stage
  H->>S: POST /api/hubspot/webhook (signed v3)
  S->>S: verify signature + timestamp
  S->>D: insert events, ON CONFLICT (event_id) DO NOTHING
  B->>S: /activity (auto-refresh) shows both directions
```

```
app/
  request/              multi-step form (client) + thanks page
  activity/             live log: submissions → HubSpot, webhooks → app
  api/hubspot/webhook/  webhook receiver
lib/
  hubspot/              typed client, contacts, companies, deals, associations, webhook signature
  submit/               sync orchestration (pure, testable) + the Server Function
  form/                 config (brand, services), Zod schemas, persisted store
  db/                   server-only Supabase access
scripts/hubspot-setup.ts   creates the custom unique properties (idempotent)
supabase/migrations/       tables + RLS
tests/                     Vitest, including an in-memory fake HubSpot
```

---

## Design decisions

### 1. Send once, at confirmation

The form never writes to the CRM while the user is still typing. Partial leads in a CRM create noise for sales, and confirming makes the intent explicit. The trade-off is losing abandoned-form data. If that data matters, the right place for it is a separate "abandoned" signal, not half-filled contacts.

State lives in a Zustand store persisted to **`sessionStorage`**, not `localStorage`: answers survive a refresh but don't outlive the tab, which matters on shared computers.

### 2. Contacts: upsert by email

`POST /crm/objects/2026-09/0-1/batch/upsert` with `idProperty: "email"`. HubSpot treats email as the contact's unique key, so this is one atomic create-or-update. A search-then-create would race. Emails are normalized (trimmed, lowercased) **before** validation, so ` Ada@ACME.io ` and `ada@acme.io` are the same contact.

### 3. Deals: idempotency key + unique property

A deal has no natural key, and that is where most "duplicate deals" bugs come from. Here:

1. The browser creates a `submissionId` (UUID) once per request and sends it with **every** attempt.
2. The deal stores it in `demo_submission_id`, a custom property with `hasUniqueValue: true`.
3. On submit: **search** by that property. If found, return it **untouched**. Otherwise **upsert** by it.

Why both? Each covers a failure of the other:

- **Upsert alone** would overwrite `dealstage` on a retry. A deal that sales already moved to "Contract sent" would jump back to the first stage.
- **Search alone** is not enough: HubSpot's search index is eventually consistent, so a retry seconds after a create may not find the deal. Two racing requests would both miss it. The unique-property upsert makes HubSpot itself reject the duplicate, so both land on one record.

Covered by tests: the same submission sent three times, a search index that lags, and a stage already moved by sales. `npm run hubspot:smoke` checks the same thing against a real portal: one send, a retry and two concurrent sends resolve to one deal.

One nuance: if a retry lands *while* the search index still lags (seconds after the create), the upsert path runs and rewrites the deal with its initial values. That window is too short for sales to have moved the deal, so it's an accepted trade-off.

### 4. Companies: domain, carefully

The HubSpot **API does not deduplicate companies by domain** (the UI and the auto-association setting do). So:

- Domain comes from the work email, normalized (`www.` stripped, lowercased).
- Personal providers (gmail, outlook, icloud…) → **no company**. Otherwise every Gmail user would be associated with a company called "gmail.com".
- **Search by `domain` first**. This reuses companies created by sales, imports or HubSpot's auto-association, which never carry our key.
- Not found → **upsert by `demo_domain_key`** (unique). Two people from the same new company submitting at the same time converge on one record.

> If the portal has *"Automatically create and associate companies with contacts"* enabled, HubSpot may create the company asynchronously after the contact upsert. The domain search reuses it when it's already there; a tight race can still produce a duplicate. For portals integrating via API, it's cleaner to turn that setting off and let the integration own company creation.
>
> **This happened in the demo portal.** On the very first sync, HubSpot's setting created a company for `acme-demo.io` (`hs_object_source: CRM_SETTING`) **0.3 s before** the integration's upsert created its own (`INTEGRATION`). Contact and company were upserted in parallel, so neither saw the other. The fix is operational, not code: turn the setting off (*Settings → Objects → Companies*) and merge the two records. Every later submission resolved to a single company.

### 5. Associations

`PUT /crm/objects/2026-09/{from}/{id}/associations/default/{to}/{id}` for deal→contact, deal→company and contact→company. Re-linking already-linked records leaves them linked, so the whole sync can be re-run safely.

### 6. One typed client instead of the SDK

The integration needs five operations. A ~150-line `fetch` client keeps every path, body and retry visible. It provides:

- Typed `HubSpotError` (`status`, `category`, `correlationId`, `retryable`).
- Retries on network errors, `429`, `423` and `5xx`, with exponential backoff and full jitter, honouring `Retry-After`. **Retries are safe only because every write is idempotent.** That's the point of decisions 2 to 5.
- No retries on `4xx` validation errors.
- Object type **ids** (`0-1`, `0-2`, `0-3`) instead of names, and a configurable date-based API version (`HUBSPOT_API_VERSION`, default `2026-09`).

### 7. The webhook

`POST /api/hubspot/webhook`:

1. Reads the **raw body** and verifies `X-HubSpot-Signature-v3`: `base64(HMAC-SHA256(clientSecret, method + uri + body + timestamp))`.
   - Uses a constant-time comparison.
   - Rejects timestamps older than 5 minutes (replay).
   - Decodes the URI only as HubSpot specifies.
   - Hashing the raw body matters: re-serialising parsed JSON can change bytes and break the hash.
2. Validates the shape with Zod.
3. Stores events with `event_id` as primary key and `ON CONFLICT DO NOTHING`. HubSpot delivers **at least once**, so this makes processing effectively exactly-once.
4. Answers fast. Storage failure → `503`, so HubSpot redelivers, and the dedupe makes that safe.

A real delivery for the `object.propertyChange` subscription on deals looks like this (HubSpot sends an array of these, ids trimmed):

```json
[{
  "eventId": 2432572506,
  "subscriptionType": "object.propertyChange",
  "objectTypeId": "0-3",
  "objectId": 70020733812,
  "propertyName": "dealstage",
  "propertyValue": "qualifiedtobuy",
  "changeSource": "CRM_UI",
  "occurredAt": 1797559412644,
  "attemptNumber": 0,
  "isSensitive": false,
  "portalId": "…", "appId": "…", "subscriptionId": "…", "sourceId": "…"
}]
```

Behind a proxy or tunnel the signed URL can differ from what Next sees. The route uses `x-forwarded-host`, and `HUBSPOT_WEBHOOK_URL` overrides it explicitly.

### 8. Supabase: optional and locked down

Supabase is an **audit trail**, not the CRM. It stores only a first name, the email **domain**, HubSpot ids and the status. Tables have **RLS on and no policies**, so the anon key can do nothing. Only the server, using the secret key, can read or write. Without Supabase the sync still works; only `/activity` is disabled.

### 9. Abuse protection

The form is public and writes into a real CRM, so a bot could flood HubSpot with junk contacts and burn API quota. Two layers sit in front of the sync, cheapest first:

1. **Cloudflare Turnstile** (`lib/security/turnstile.ts`). An invisible challenge (`appearance: "interaction-only"`), verified server-side against `siteverify` with the visitor's IP. Details:
   - It checks the `action`, so a token minted elsewhere doesn't work.
   - Tokens are **single-use and expire after 5 minutes**, so the widget is reset after every attempt. Idempotency still holds because it hangs off `submissionId`, not off the token.
   - Without a secret the check is skipped in dev and preview, but **fails closed in production**.
2. **Rate limit per IP** (`supabase/migrations/002_rate_limit.sql`). At most 5 *distinct* submissions per IP per hour:
   - Retries of the same `submissionId` count once, so our own idempotent retries never lock a real user out.
   - Only a salted SHA-256 of the IP is stored, and rows are pruned after a day.
   - If the check itself errors, the request is allowed: Turnstile still stands, and losing a real lead is worse than one extra request.

Bots without a valid token never reach the rate-limit table, Supabase or HubSpot.

### 10. Re-skinnable

Brand, services, amounts and timelines live in `lib/form/config.ts`. Adapting the demo to another business means editing that file, not the integration.

---

## Run it locally

**Requirements:** Node ≥ 20.9, a HubSpot account (a free [developer test account](https://developers.hubspot.com/) is ideal), and optionally a Supabase project.

```bash
npm install
cp .env.example .env.local
```

### HubSpot

HubSpot stopped allowing new *legacy private apps* in October 2026. The app therefore lives in this repo as a **developer-platform project** (`hubspot/`), with static auth. Its scopes and webhook subscription are code, in `hubspot/src/app/*-hsmeta.json`.

1. Install the CLI and authenticate it with a personal access key:

   ```bash
   npm install -g @hubspot/cli
   hs account auth
   ```

2. Upload and install the app:

   ```bash
   cd hubspot && hs project upload && hs project install-app
   ```

3. In HubSpot, open *Development → Projects → vykora-hubspot-demo → the app*:
   - **Distribution** tab → *Show* the access token → `HUBSPOT_ACCESS_TOKEN`
   - **Auth** tab → client secret → `HUBSPOT_CLIENT_SECRET`
4. Create the custom unique properties (safe to re-run), then run the end-to-end check against your portal:

   ```bash
   npm run hubspot:setup
   npm run hubspot:smoke   # sends one submission 4 times (incl. concurrent) and asserts 1 deal
   ```

5. Webhook: set `targetUrl` in `hubspot/src/app/webhooks/webhooks-hsmeta.json` to `https://<public-host>/api/hubspot/webhook`. Set the `dealstage` subscription to `"active": true`, then run `hs project upload` again.

### Supabase (optional)

Run `supabase/migrations/001_init.sql` and `002_rate_limit.sql` in the SQL editor. Then set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (the secret / service-role key, server-only).

### Go

```bash
npm run dev        # http://localhost:3000
npm test           # Vitest
npm run typecheck
npm run lint
```

## Deploy (Vercel)

Import the repo and add the same environment variables in *Project → Settings → Environment Variables*. Then point the HubSpot webhook at `https://<your-domain>/api/hubspot/webhook`. No other configuration is needed.

## Tests

`tests/support/fake-hubspot.ts` is an in-memory HubSpot that implements upsert with unique properties, search (with optional **index lag**), associations, and injected `429`/`5xx` failures. The suite checks:

- **One contact, one company and one deal** after the same submission is sent three times.
- A deal moved by sales keeps its stage after a retry.
- A lagging search index still yields one deal.
- Concurrent submissions from the same domain share one company.
- An existing company (created outside the app) is reused.
- Gmail-style addresses create no company.
- Retry and backoff behaviour, and no retries on `4xx`.
- Turnstile: skipped in dev, fails closed in production, reused token, action mismatch, network failure. IP extraction and salted hashing.
- Webhook signature: valid, tampered, wrong secret, replayed, URI decoding, and a reference HMAC computed with OpenSSL.

## What I'd add for production

- **Outbox / queue** (e.g. Vercel Queues, Inngest): confirm instantly and sync in the background with durable retries. The idempotency design already allows it.
- **OAuth** instead of a static token when the integration must serve several HubSpot portals.
- **Async webhook processing**: store first, then process from a queue.
- Alerting on `failed` submissions and on webhook signature failures.

---

Made with ☕ in Argentina by [Vykora](https://vykora.com): web development and HubSpot integrations for companies.
