# Headless Storefront Switchboard

[![CI](https://github.com/afshinhaghighat/headless-storefront-switchboard/actions/workflows/ci.yml/badge.svg)](https://github.com/afshinhaghighat/headless-storefront-switchboard/actions/workflows/ci.yml)
[![Pages](https://github.com/afshinhaghighat/headless-storefront-switchboard/actions/workflows/pages.yml/badge.svg)](https://afshinhaghighat.github.io/headless-storefront-switchboard/)
[![License](https://img.shields.io/github/license/afshinhaghighat/headless-storefront-switchboard)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)

**One storefront UI, two interchangeable commerce backends.** A Next.js storefront talks to a provider-neutral commerce contract. Two adapters translate a GraphQL-style API ("Ledger") and a REST-style API ("Parcel") into that contract, Zod validates both sides, MSW serves both backends from one seeded catalog, and the same Playwright flow passes against each.

**[Live demo →](https://afshinhaghighat.github.io/headless-storefront-switchboard/)** · [How it works](https://afshinhaghighat.github.io/headless-storefront-switchboard/how-it-works/) · [Case study](docs/case-study.md) · [Contract reference](docs/contract.md)

![The Tidewater Supply Co. storefront with the Ledger backend plugged in](docs/images/storefront-hero-v2.png)

## What it's for

Headless commerce makes it tempting to read provider fields straight into components: a `"24.00"` price string here, an `availableForSale` flag there, a `userErrors` code check in a button handler. That works until you need a second backend, a migration, or a test that doesn't hit the real API.

This repo is a worked example of the alternative, small enough to read in an afternoon:

- **A contract in the middle.** Products, variants, carts, money, stock and errors as Zod schemas and TypeScript types (`src/commerce`).
- **Translators at the edges.** Each adapter validates its provider's raw payload, maps it with pure functions, and validates the result again (`src/adapters/*`).
- **Same outcomes, different wire formats.** Prices, sales, low stock, backorders, sold-out and "not offered" variants, stock races, throttling and malformed data all reach the UI as the same states and the same copy.
- **Fixtures as a first-class backend.** Both providers are MSW handlers generated from one seed, with flags to inject stock races, outages, bad payloads and latency, in the browser or in Node.

## Try it

| | |
|---|---|
| Re-plug the cable | Switch between **Ledger** and **Parcel** in the header. Every page re-renders from the other API. |
| Pick tricky variants | The [Merino Watch Cap](https://afshinhaghighat.github.io/headless-storefront-switchboard/products/merino-watch-cap/) has a sold-out size, a low-stock size and a color made in one size only. |
| Break a backend | Open the **Wire tap** (bottom right) and flip *Stock race*, *Throttle/Outage* or *Bad payload*, or add `?faults=parcel:stock` to the URL. |
| Read the wire | The Wire tap shows each provider's raw response next to the normalized value the UI received. |
| Race both | [How it works](https://afshinhaghighat.github.io/headless-storefront-switchboard/how-it-works/) arms a stock race on both backends and shows the messages side by side. |

<table>
  <tr>
    <td><img src="docs/images/product-variants-v2.png" alt="Product page with a color that is made in one size only" /></td>
    <td><img src="docs/images/stock-conflict-v2.png" alt="A retryable stock conflict on the Parcel backend" /></td>
  </tr>
  <tr>
    <td><img src="docs/images/wire-tap-v2.png" alt="The wire tap comparing Parcel's raw cart with the normalized cart, in dark mode" /></td>
    <td><img src="docs/images/translation-lab-v2.png" alt="The translation lab showing Ledger and Parcel payloads and the identical normalized variant" /></td>
  </tr>
</table>

## Quick start

Requires Node 22 or newer.

```bash
git clone https://github.com/afshinhaghighat/headless-storefront-switchboard.git
cd headless-storefront-switchboard
npm ci
npm run dev          # http://localhost:3000
```

No accounts or API keys: both backends run in your browser through a service worker.

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server with both fixture backends |
| `npm test` | Contract and translator tests (Vitest + MSW in Node) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Static export to `out/` (set `PAGES_BASE_PATH` for a sub-path) |
| `npm run test:e2e` | Playwright against the built `out/` folder, both providers, desktop and mobile |
| `npm run test:all` | All of the above in order |

For Playwright, run `npx playwright install chromium` once (or set `PW_CHROMIUM_PATH` to an existing Chromium).

## Worked example

Both providers describe the same backordered tote in their own way:

```jsonc
// Ledger (GraphQL)                         // Parcel (REST)
{                                           {
  "price": { "amount": "58.00",               "calculated_price": {
             "currencyCode": "USD" },           "calculated_amount": 5800,
  "compareAtPrice": { "amount": "58.00",        "original_amount": 5800,
                      "currencyCode": "USD" },  "currency_code": "usd" },
  "availableForSale": true,                   "manage_inventory": true,
  "quantityAvailable": 0,                     "allow_backorder": true,
  "currentlyNotInStock": true,                "inventory_quantity": 0,
  "backorderLeadDays": { "value": "14" }      "metadata": { "lead_days": 14 }
}                                           }
```

Either adapter returns exactly this:

```ts
const result = await provider.getProduct("waxed-canvas-tote");
// result.value.variants[1] →
{
  sku: "TOTE-SND",
  title: "Sand",
  options: { Color: "Sand" },
  price: { amount: 5800, currency: "USD" },
  compareAtPrice: null,                       // equal compare-at is not a sale
  stock: { status: "backorder", shipsInDays: 14 },
  purchasable: true,
}
```

And a stock race fails differently on each provider (`200 + userErrors[MERCHANDISE_NOT_ENOUGH_STOCK]` vs `409 insufficient_inventory`) but both resolve to:

```ts
{ ok: false, error: { kind: "stock_conflict", retryable: true, variantId, available: 0, message } }
// The UI shows: "That item just ran low. Someone got there first, so your cart wasn't changed. Try again in a moment."
```

Expected output of `npm test`:

```
 ✓ tests/translate.test.ts (30 tests)
 ✓ tests/contract.test.ts (35 tests)

 Test Files  2 passed (2)
      Tests  65 passed (65)
```

## How it works

```
Routes (/ · /products/[handle] · /cart)
  └─ Query layer   useProducts · useProduct · useCart   (keys start with the provider id)
      └─ CommerceProvider contract   Result<T, CommerceError> + Zod schemas
          ├─ Ledger adapter  (GraphQL: decimal strings, userErrors, throttling as 200)
          │    └─ MSW fixture  https://ledger.example/api/2026-10/graphql.json
          └─ Parcel adapter  (REST: integer cents, HTTP 404/409/503, delete returns parent)
               └─ MSW fixture  https://parcel.example/store
```

```
src/
├─ commerce/       contract.ts (Zod schemas), errors.ts, money.ts, provider.ts, trace.ts
├─ adapters/
│  ├─ shared.ts    normalizeStock, normalizeCompareAt, parse + trace helpers
│  ├─ ledger/      schema.ts (raw Zod), queries.ts, translate.ts, adapter.ts
│  ├─ parcel/      schema.ts (raw Zod), translate.ts, adapter.ts
│  └─ registry.ts  the list of switchable providers
├─ fixtures/       seed.ts, ledger-backend.ts, parcel-backend.ts, store.ts, faults.ts
├─ query/          cache.ts, hooks.ts, provider-context.tsx
├─ components/     storefront UI, switchboard, wire tap, translation lab
└─ app/            Next.js routes (static export)
tests/             contract + translator tests (Vitest, MSW in Node)
e2e/               Playwright acceptance flow, run per provider
```

Read more in the **[contract reference](docs/contract.md)**: the provider interface, every mapping rule with examples, fixture flags, and a step-by-step guide to adding a third adapter.

## Acceptance checks

| Check | Where |
|---|---|
| The same browsing and cart test passes against both adapters | `e2e/storefront.spec.ts` → `storefront on ledger` / `storefront on parcel` |
| A provider-specific stock error renders the same retryable cart message in both | `e2e/storefront.spec.ts` → `both providers show an identical stock-conflict message` |
| Every adapter passes the same contract suite | `tests/contract.test.ts` (`describe.each` over adapters) |
| Quickstart works from a clean checkout | [docs/acceptance.md](docs/acceptance.md) |

## Known limitations

- Ledger and Parcel are fixtures modelled on common API styles, not real services. Real adapters also need auth, pagination, rate-limit backoff and webhooks.
- One currency (USD). No checkout, tax, shipping or discounts.
- Carts don't migrate between providers; each backend keeps its own.
- Ledger's stock error has no count, so its adapter makes one follow-up availability request on that path.
- The demo needs service workers, so it won't run in some private-browsing modes.

## Why there's no npm package

The reusable part here is the pattern (contract, translators, shared contract suite, fixture flags), not a library you'd install. Copy `src/commerce` and `src/adapters/shared.ts` as a starting point.

## Changelog and versions

Every merged change is logged in [CHANGELOG.md](CHANGELOG.md), and each version is tagged with a [GitHub release](https://github.com/afshinhaghighat/headless-storefront-switchboard/releases). Fixes are patch releases and new features are minor releases; while the version is 0.x, a breaking change is a minor release marked **Breaking:** in the changelog. Each pull request adds a changeset (`npx changeset`); see [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE) © [Afshin Haghighatnia](https://afshin.dev)
