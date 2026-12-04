# Reproducing the acceptance checks

Everything below runs from a clean checkout with Node 22 or 24 and no accounts or API keys.

```bash
git clone https://github.com/afshinhaghighat/headless-storefront-switchboard.git
cd headless-storefront-switchboard
npm ci
```

## 1. Contract suite (both adapters)

```bash
npm test
```

Expected:

```
 ✓ tests/translate.test.ts (30 tests)
 ✓ tests/contract.test.ts (35 tests)

 Test Files  2 passed (2)
      Tests  65 passed (65)
```

`tests/contract.test.ts` is one `describe.each` over both adapters (17 tests each) plus a test that all six products normalize identically.

## 2. Same browsing and cart flow on both adapters

```bash
npx playwright install chromium   # once
npm run build
npm run test:e2e
```

Expected: `30 passed`. The spec runs on a desktop and a Pixel 7 project. For each of `ledger` and `parcel` it:

1. opens the catalog and checks all six products,
2. picks the Rust cap (made in M only), then the sold-out Navy L, then the low-stock Navy M,
3. adds two to the cart, raises the quantity to 3 and back to 2 in the cart, then removes the line,
4. checks sale prices and the backorder label,
5. arms the provider's stock-race fixture and checks the retryable message, then retries successfully,
6. checks a real shortage ("Only 3 left"), an outage with retry, and that malformed data is refused.

## 3. A provider-specific stock error renders the same retryable message

Covered by the `both providers show an identical stock-conflict message` test. By hand:

- <http://localhost:3000/products/enamel-camp-mug/?provider=ledger&faults=ledger:stock> → *Add to cart*
- <http://localhost:3000/products/enamel-camp-mug/?provider=parcel&faults=parcel:stock> → *Add to cart*

Both show **"That item just ran low. Someone got there first, so your cart wasn't changed. Try again in a moment."** with a *Try again* button that succeeds. Open the Wire tap to see that Ledger answered `200` with `userErrors` and Parcel answered `409`.

## 4. Quickstart

```bash
npm run dev
```

Open <http://localhost:3000>, switch providers in the header, and follow the main workflow above. To check the GitHub Pages build locally:

```bash
PAGES_BASE_PATH=/headless-storefront-switchboard npm run build
```
