import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Case study · Headless Storefront Switchboard" };

export default function CaseStudyPage() {
  return (
    <article className="case">
      <p className="eyebrow">Case study</p>
      <h1>Moving a storefront between commerce backends without rewriting it</h1>
      <p className="lede">
        A small shop wanted to try a second commerce platform without rebuilding its storefront or running a risky cut-over. This is how one contract, two
        adapters and a shared test suite made the backend a switch instead of a project.
      </p>

      <div className="stats">
        <div className="stat">
          <strong>0</strong>
          <span>provider fields read by pages or components</span>
        </div>
        <div className="stat">
          <strong>17 × 2</strong>
          <span>contract tests, the same file run against each adapter</span>
        </div>
        <div className="stat">
          <strong>6 / 6</strong>
          <span>products normalize to identical data on both backends</span>
        </div>
        <div className="stat">
          <strong>1</strong>
          <span>Playwright spec, run once per provider</span>
        </div>
      </div>

      <section>
        <h2>The starting constraints</h2>
        <ul>
          <li>
            The storefront was written against <strong>Ledger</strong>, a GraphQL API. Components parsed <code>&quot;24.00&quot;</code> price strings, read{" "}
            <code>availableForSale</code> and <code>quantityAvailable</code>, and checked <code>userErrors</code> codes inline.
          </li>
          <li>
            The candidate replacement, <strong>Parcel</strong>, is REST: prices are integer cents, stock is <code>allow_backorder</code> plus{" "}
            <code>inventory_quantity</code>, and failures are HTTP 404/409/503 responses.
          </li>
          <li>Neither platform could be changed. The shop wanted the same screens, the same copy and the same behaviour on both while they compared.</li>
          <li>There was no shared staging data, so testing against both meant either two live accounts or fixtures.</li>
        </ul>
      </section>

      <section>
        <h2>What changed</h2>
        <ol>
          <li>
            <strong>A provider-neutral contract.</strong> Money is always integer minor units with an upper-case currency. Stock is a closed union of four
            shopper-facing outcomes. Every failure is one of five <code>CommerceError</code> kinds with a <code>retryable</code> flag. All of it is Zod
            schemas, so the types and the runtime checks can&apos;t drift.
          </li>
          <li>
            <strong>Translators at the edge.</strong> Each adapter validates the raw payload with its own Zod schema, translates it with pure functions, and
            validates the result against the contract. Malformed data becomes a <code>contract_violation</code> instead of a wrong price on screen.
          </li>
          <li>
            <strong>Shared rules, not shared guesses.</strong> &quot;Is this a sale?&quot;, &quot;is this low stock?&quot; and &quot;what does the shopper read?&quot; are
            answered once, in <code>normalizeCompareAt</code>, <code>normalizeStock</code> and <code>describeError</code>. Adapters only say what their provider
            means.
          </li>
          <li>
            <strong>A query layer keyed by provider.</strong> Routes call <code>useProducts</code>, <code>useProduct</code> and <code>useCart</code>. Keys start
            with the provider id, so switching never shows one backend&apos;s data under the other&apos;s name, and each backend keeps its own cart.
          </li>
          <li>
            <strong>One seed, two fixtures.</strong> Both MSW backends render the same seeded catalog into their own wire formats, with flags for stock races,
            outages, malformed payloads and latency. The same handlers serve the browser demo and the Node test suite.
          </li>
        </ol>
      </section>

      <section>
        <h2>The awkward parts</h2>
        <ul>
          <li>
            <strong>Ledger&apos;s stock error carries no count.</strong> Parcel&apos;s 409 includes <code>available</code>; Ledger only returns a{" "}
            <code>MERCHANDISE_NOT_ENOUGH_STOCK</code> user error. The Ledger adapter makes one follow-up availability query so both report &quot;Only 3 left&quot;.
          </li>
          <li>
            <strong>Throttling looks like success.</strong> Ledger answers HTTP 200 with a top-level <code>errors</code> array. The adapter checks for it before
            reading <code>data</code>, so it maps to the same retryable <code>provider_unavailable</code> as Parcel&apos;s 503.
          </li>
          <li>
            <strong>&quot;No sale&quot; has three spellings.</strong> Null, zero, or a compare-at price equal to the price. Only a strictly higher price is a sale.
          </li>
          <li>
            <strong>Unavailable is not sold out.</strong> A missing option combination (Rust in size S) is &quot;not offered&quot;; choosing it jumps to the nearest variant
            that exists. A sold-out variant stays selectable so the shopper can see it exists.
          </li>
        </ul>
      </section>

      <section>
        <h2>Evidence</h2>
        <ul>
          <li>
            <code>tests/contract.test.ts</code> runs 17 assertions against each adapter, plus a cross-check that all six products normalize to byte-identical data
            once provider ids are stripped.
          </li>
          <li>
            <code>e2e/storefront.spec.ts</code> runs the same browse → variant → add-to-cart → quantity update flow against both providers in Chromium (desktop and Pixel 7), then
            arms each provider&apos;s stock-race fixture and asserts the cart error title and text are identical.
          </li>
          <li>
            The <Link href="/how-it-works/">How it works</Link> page shows raw Ledger and Parcel payloads next to the normalized value, and races both backends
            live.
          </li>
          <li>Provider-specific code lives only in <code>src/adapters/ledger</code> and <code>src/adapters/parcel</code>.</li>
        </ul>
      </section>

      <section>
        <h2>Limits</h2>
        <ul>
          <li>Both backends are fixtures modelled on common API styles, not real services. Real adapters need auth, pagination and rate-limit handling.</li>
          <li>One currency (USD) and no checkout, tax or shipping.</li>
          <li>Carts don&apos;t move between providers; switching shows the other backend&apos;s cart.</li>
          <li>The Ledger stock count costs one extra request on the error path.</li>
        </ul>
      </section>
    </article>
  );
}
