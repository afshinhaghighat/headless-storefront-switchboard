# Case study: moving a storefront between commerce backends without rewriting it

> A small shop wanted to try a second commerce platform without rebuilding its storefront or running a risky cut-over. This is how one contract, two adapters and a shared test suite made the backend a switch instead of a project.

The shop, both platforms and all data are fictional; the patterns and the code are real and live in this repo. The same write-up is in the demo at [/case-study](https://afshinhaghighat.github.io/headless-storefront-switchboard/case-study/).

| | |
|---|---|
| **0** | provider fields read by pages or components |
| **17 × 2** | contract tests, the same file run against each adapter |
| **6 / 6** | products normalize to identical data on both backends |
| **1** | Playwright spec, run once per provider (desktop and mobile) |

## The starting constraints

- The storefront was written against **Ledger**, a GraphQL API. Components parsed `"24.00"` price strings, read `availableForSale` and `quantityAvailable`, and checked `userErrors` codes inline.
- The candidate replacement, **Parcel**, is REST: prices are integer cents, stock is `allow_backorder` plus `inventory_quantity`, and failures are HTTP 404/409/503 responses.
- Neither platform could be changed. The shop wanted the same screens, the same copy and the same behaviour on both while they compared.
- There was no shared staging data, so testing against both meant either two live accounts or fixtures.

## What changed

1. **A provider-neutral contract.** Money is always integer minor units with an upper-case currency. Stock is a closed union of four shopper-facing outcomes. Every failure is one of five `CommerceError` kinds with a `retryable` flag. All of it is Zod schemas, so the types and the runtime checks can't drift.
2. **Translators at the edge.** Each adapter validates the raw payload with its own Zod schema, translates it with pure functions, and validates the result against the contract. Malformed data becomes a `contract_violation` instead of a wrong price on screen.
3. **Shared rules, not shared guesses.** "Is this a sale?", "is this low stock?" and "what does the shopper read?" are answered once, in `normalizeCompareAt`, `normalizeStock` and `describeError`. Adapters only say what their provider means.
4. **A query layer keyed by provider.** Routes call `useProducts`, `useProduct` and `useCart`. Keys start with the provider id, so switching never shows one backend's data under the other's name, and each backend keeps its own cart.
5. **One seed, two fixtures.** Both MSW backends render the same seeded catalog into their own wire formats, with flags for stock races, outages, malformed payloads and latency. The same handlers serve the browser demo and the Node test suite.

## The awkward parts

- **Ledger's stock error carries no count.** Parcel's 409 includes `available`; Ledger only returns a `MERCHANDISE_NOT_ENOUGH_STOCK` user error. The Ledger adapter makes one follow-up availability query so both report "Only 3 left".
- **Throttling looks like success.** Ledger answers HTTP 200 with a top-level `errors` array. The adapter checks for it before reading `data`, so it maps to the same retryable `provider_unavailable` as Parcel's 503.
- **"No sale" has three spellings.** Null, zero, or a compare-at price equal to the price. Only a strictly higher price is a sale.
- **Unavailable is not sold out.** A missing option combination (Rust in size S) is "not offered"; choosing it jumps to the nearest variant that exists. A sold-out variant stays selectable so the shopper can see it exists.

## Evidence

- `tests/contract.test.ts` runs 17 assertions against each adapter, plus a cross-check that all six products normalize to identical data once provider ids are stripped.
- `e2e/storefront.spec.ts` runs the same browse → variant → add-to-cart → quantity update flow against both providers in Chromium (desktop and Pixel 7), then arms each provider's stock-race fixture and asserts the cart error title and text are identical.
- The [How it works](https://afshinhaghighat.github.io/headless-storefront-switchboard/how-it-works/) page shows raw Ledger and Parcel payloads next to the normalized value, and races both backends live.
- Provider-specific code lives only in `src/adapters/ledger` and `src/adapters/parcel`.

![Both backends fail a stock race in different ways and show the same message](images/stock-duel-v2.png)

## Limits

- Both backends are fixtures modelled on common API styles, not real services. Real adapters need auth, pagination and rate-limit handling.
- One currency (USD) and no checkout, tax or shipping.
- Carts don't move between providers; switching shows the other backend's cart.
- The Ledger stock count costs one extra request on the error path.
