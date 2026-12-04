# Contract reference

Everything the storefront knows about commerce is in `src/commerce`. Adapters translate *into* it; pages, hooks and tests only read *from* it.

- [The provider interface](#the-provider-interface)
- [Types](#types)
- [Errors](#errors)
- [Mapping rules and examples](#mapping-rules-and-examples)
- [Fixture flags](#fixture-flags)
- [Adding a third adapter](#adding-a-third-adapter)

## The provider interface

```ts
// src/commerce/provider.ts
interface CommerceProvider {
  readonly id: string;
  readonly label: string;
  readonly style: string; // one line for the demo, e.g. "REST · integer cents · HTTP 409s"

  listProducts(): Promise<Result<ProductSummary[]>>;
  getProduct(handle: string): Promise<Result<Product>>;

  createCart(): Promise<Result<Cart>>;
  getCart(cartId: string): Promise<Result<Cart>>;
  addLine(cartId: string, input: { variantId: string; quantity: number }): Promise<Result<Cart>>;
  updateLine(cartId: string, lineId: string, quantity: number): Promise<Result<Cart>>; // 0 removes
  removeLine(cartId: string, lineId: string): Promise<Result<Cart>>;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: CommerceError };
```

Rules every adapter follows:

1. **Never throw for expected failures.** Network errors, HTTP errors, business errors and bad payloads all resolve to `{ ok: false, error }`.
2. **Validate twice.** Parse the raw payload with the adapter's own Zod schema, translate, then parse the result with the contract schema (`contract.product`, `contract.cart`, `contract.summaries` in `adapters/shared.ts`). Either failure is a `contract_violation`.
3. **Every cart mutation returns the whole cart.** If the provider returns something else (Parcel's delete returns `{ deleted, parent }`), dig the cart out.
4. **Validate input before the network.** Quantities outside 1–99 (0–99 for updates) are `invalid_input` without a request.
5. **Report every call** through `sendTraced`, so the wire tap can show raw vs normalized.

## Types

All defined as Zod schemas in `src/commerce/contract.ts`; the TypeScript types are inferred from them.

| Type | Shape | Notes |
|---|---|---|
| `Money` | `{ amount: int ≥ 0, currency: "USD" }` | Minor units (cents). Currency is upper-case ISO 4217. Never a float or a string. |
| `StockState` | `in_stock` · `low_stock { remaining }` · `backorder { shipsInDays \| null }` · `sold_out` | A closed set of shopper-facing outcomes. `LOW_STOCK_THRESHOLD = 5`. |
| `Variant` | `id, sku, title, options, price, compareAtPrice \| null, stock, purchasable` | `compareAtPrice` is only set when it is a real discount. `purchasable` is `stock.status !== "sold_out"`. |
| `Product` | `id, handle, title, description, vendor, artwork, tags, options, variants, priceRange` | An option combination with no variant is "not offered". |
| `ProductSummary` | Product basics + `available`, `onSale` | Built from a full product with `summarize()`, so catalog and detail never disagree. |
| `Cart` | `id, lines, itemCount, subtotal` | |
| `CartLine` | `id, variantId, productHandle, productTitle, variantTitle, artwork, options, quantity, unitPrice, lineTotal` | Enough to render the cart without another product request. |

IDs are opaque and provider-specific (`gid://ledger/ProductVariant/1000` vs `variant_mug_sea`). Handles and SKUs are shared.

## Errors

```ts
type CommerceError =
  | { kind: "stock_conflict"; retryable: true; variantId: string; available: number | null; message: string }
  | { kind: "provider_unavailable"; retryable: true; status: number | null; message: string }
  | { kind: "not_found"; retryable: false; resource: "product" | "variant" | "cart" | "line"; message: string }
  | { kind: "invalid_input"; retryable: false; message: string }
  | { kind: "contract_violation"; retryable: false; issues: string[]; message: string };
```

`message` keeps the provider's own words for logs and the wire tap. The UI never shows it: `describeError(error)` in `src/commerce/errors.ts` turns `kind` (and `available`) into the shopper-facing title and sentence, so both providers read the same.

| Situation | Ledger | Parcel | Result |
|---|---|---|---|
| Not enough stock | `200`, `userErrors: [{ code: "MERCHANDISE_NOT_ENOUGH_STOCK" }]`; count fetched with `VariantAvailability` | `409 { code: "insufficient_inventory", available }` | `stock_conflict` |
| Throttled / down | `200 { errors: [{ extensions: { code: "THROTTLED" } }] }` | `503`, `429` | `provider_unavailable` |
| Network failure | `fetch` rejects | `fetch` rejects | `provider_unavailable` (`status: null`) |
| Unknown product | `data.product: null` | `products: []` | `not_found` / `product` |
| Unknown cart | `cart: null`, or `userErrors[field: cartId]` | `404` | `not_found` / `cart` |
| Unknown line | `userErrors[field: lines.0.id]` | `404 "Line item not found"` | `not_found` / `line` |
| Bad payload | e.g. `price: null` | e.g. `calculated_price` missing | `contract_violation` with Zod issues |

## Mapping rules and examples

### Money

| Provider value | Rule | Result |
|---|---|---|
| Ledger `{ amount: "18.50", currencyCode: "USD" }` | `decimalToMinor` parses digits, no floating point | `{ amount: 1850, currency: "USD" }` |
| Ledger `{ amount: "0.29" }` | (a float would give 28.999…) | `29` |
| Ledger `{ amount: "2.345" }` | More precision than the currency allows | throws → `contract_violation` |
| Parcel `{ calculated_amount: 1850, currency_code: "usd" }` | Already minor units; currency upper-cased | `{ amount: 1850, currency: "USD" }` |

### Sales (`normalizeCompareAt`)

| Compare-at | Price | Result |
|---|---|---|
| `null` | 2400 | `null` |
| 2400 (Ledger and Parcel both echo the price when there is no sale) | 2400 | `null` |
| 0 | 2400 | `null` |
| 2200 in another currency | 1850 | `null` |
| 2200 | 1850 | `{ amount: 2200 }` → shown as a sale |

### Stock (`normalizeStock`)

Each adapter answers four questions about its provider's data, then the shared function decides the outcome:

```ts
interface RawStock {
  sellable: boolean;        // Ledger: availableForSale. Parcel: !manage_inventory || qty > 0 || allow_backorder
  quantity: number | null;  // Ledger: quantityAvailable. Parcel: inventory_quantity (null if not managed)
  backorder: boolean;       // Ledger: currentlyNotInStock. Parcel: allow_backorder
  leadDays: number | null;  // Ledger: metafield shipping.backorder_lead_days. Parcel: metadata.lead_days
}
```

| Input | Outcome |
|---|---|
| `quantity: null`, sellable | `in_stock` |
| `quantity > 5` | `in_stock` |
| `quantity` 1–5 | `low_stock { remaining: quantity }` |
| `quantity ≤ 0`, backorder and sellable | `backorder { shipsInDays: leadDays }` |
| anything else | `sold_out` |

### Images

The demo draws its own artwork, keyed by a name derived from each provider's image URL: Ledger `https://cdn.ledger.example/s/files/mug.png` → `mug`; Parcel `/static/mug-thumb.webp` → `mug`.

## Fixture flags

Both fixture backends (`src/fixtures/*-backend.ts`) render the seed catalog (`src/fixtures/seed.ts`) into their own wire format and keep carts and inventory in a tiny shared store (mirrored to `sessionStorage` in the browser). Flags are per provider (`src/fixtures/faults.ts`):

| Flag | Effect | Ledger behaviour | Parcel behaviour |
|---|---|---|---|
| `stockConflictOnce` | Next add or quantity increase fails with the provider's stock error, as if someone else just bought the last unit. Cleared after one use, so a retry succeeds. | `userErrors[MERCHANDISE_NOT_ENOUGH_STOCK]`, availability reports 0 | `409 insufficient_inventory, available: 0` |
| `outageOnce` | Next request fails. | `200` + `errors[THROTTLED]` | `503` |
| `malformedOnce` | Next product response is missing a price. | first variant `price: null` | first variant without `calculated_price` |
| `latencyMs` | Delay on every response. | | |

Ways to set them:

- **Wire tap** (bottom right of the demo): toggles and a latency slider for the active provider.
- **URL**: `?faults=<scope>:<flag>,...` where scope is `ledger`, `parcel` or omitted for both, and flag is `stock`, `outage`, `malformed` or `latency=<ms>`. Examples: `?provider=parcel&faults=parcel:stock`, `?faults=ledger:outage,latency=600`.
- **Tests**: `setFaults("parcel", { stockConflictOnce: true })`, and `resetFaults()` between tests.

Real stock rules also apply: the Chalk mug has 3 units, so adding 4 fails with `available: 3` on both providers.

## Adding a third adapter

Say you want to add **"Crate"**, another backend.

1. **Describe its wire format** in `src/adapters/crate/schema.ts` with Zod. Only include fields you read.
2. **Write pure translators** in `src/adapters/crate/translate.ts`: `translateCrateVariant`, `translateCrateProduct`, `translateCrateCart`. Use `normalizeStock`, `normalizeCompareAt`, `priceRange` and `isPurchasable` from `adapters/shared.ts` instead of re-deciding those rules. Add mapping examples to `tests/translate.test.ts`.
3. **Implement `CommerceProvider`** in `src/adapters/crate/adapter.ts`. Use `sendTraced` for every request, `parseWith` for raw payloads and `contract.*` for results. Map each provider error to one `CommerceError` kind; copy the error table above and fill in a Crate column.
4. **Register it** in `src/adapters/registry.ts` (`providers` array) and widen `ProviderId` in `src/commerce/provider.ts`. Give it an accent in `globals.css` (`.jack-crate`, `.stage-crate`, `.ink-crate`). The switchboard, wire tap and query keys pick it up automatically.
5. **Add a fixture backend** in `src/fixtures/crate-backend.ts` that renders `seedCatalog` into Crate's format, uses `store.ts` for carts and honours the four flags via `consumeFault` / `getFaults`. Add its handlers to `src/fixtures/handlers.ts`.
6. **Join the contract suite**: add an entry to `adapters` in `tests/contract.test.ts` and to the cross-provider equality test. All 17 contract tests must pass unchanged.
7. **Join the acceptance flow**: add `"crate"` to `providers` in `e2e/storefront.spec.ts`.

If a contract test fails, fix the translator, not the test: the tests describe what the shopper sees.
