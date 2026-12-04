import type { Metadata } from "next";
import { StockDuel, TranslationLab } from "../../components/TranslationLab";

export const metadata: Metadata = { title: "How it works · Headless Storefront Switchboard" };

const stockRows = [
  ["In stock", "in_stock", "quantityAvailable > 5", "inventory_quantity > 5"],
  ["Only 3 left", "low_stock { remaining }", "quantityAvailable 1–5", "inventory_quantity 1–5"],
  ["Backorder · ships in 14 days", "backorder { shipsInDays }", "availableForSale && currentlyNotInStock + lead-days metafield", "allow_backorder && qty 0 + metadata.lead_days"],
  ["Sold out", "sold_out", "availableForSale: false", "qty 0 && !allow_backorder"],
  ["Not offered", "(variant absent)", "no variant for the option combination", "no variant for the option combination"],
];

const errorRows = [
  ["Stock race / shortage", "200 + userErrors[MERCHANDISE_NOT_ENOUGH_STOCK] (count fetched separately)", "409 { code: insufficient_inventory, available }", "stock_conflict · retryable"],
  ["Throttled / down", "200 + errors[extensions.code = THROTTLED]", "503 { type: unexpected_state }", "provider_unavailable · retryable"],
  ["Network failure", "fetch rejects", "fetch rejects", "provider_unavailable · retryable"],
  ["Missing thing", "data.product: null / userErrors[field: cartId]", "404 { type: not_found }", "not_found"],
  ["Malformed payload", "price: null", "calculated_price missing", "contract_violation (Zod issues)"],
];

export default function HowItWorksPage() {
  return (
    <div className="page prose-page">
      <header className="section-head">
        <p className="eyebrow">How it works</p>
        <h1>A contract in the middle, translators at the edges</h1>
        <p className="lede">
          Pages never talk to a commerce API. They ask a small query layer, which calls a provider-neutral <code>CommerceProvider</code>. Each adapter
          translates its provider&apos;s wire format and Zod-validates both sides.
        </p>
      </header>

      <section className="diagram" aria-label="Architecture">
        <div className="tier">
          <span className="tier-label">Routes</span>
          <div className="boxes">
            <span className="box">/</span>
            <span className="box">/products/[handle]</span>
            <span className="box">/cart</span>
          </div>
        </div>
        <div className="wire" aria-hidden />
        <div className="tier">
          <span className="tier-label">Query layer</span>
          <div className="boxes">
            <span className="box wide">useProducts · useProduct · useCart — keyed by provider, de-duplicated, invalidated on stock conflicts</span>
          </div>
        </div>
        <div className="wire" aria-hidden />
        <div className="tier">
          <span className="tier-label">Contract</span>
          <div className="boxes">
            <span className="box wide brass">CommerceProvider → Result&lt;Product | Cart, CommerceError&gt; · Zod schemas</span>
          </div>
        </div>
        <div className="wire split" aria-hidden />
        <div className="tier two">
          <span className="tier-label">Adapters</span>
          <div className="boxes">
            <span className="box ledger">Ledger adapter · GraphQL</span>
            <span className="box parcel">Parcel adapter · REST</span>
          </div>
        </div>
        <div className="wire split" aria-hidden />
        <div className="tier two">
          <span className="tier-label">Fixtures</span>
          <div className="boxes">
            <span className="box dashed">MSW · ledger.example</span>
            <span className="box dashed">MSW · parcel.example</span>
          </div>
        </div>
      </section>

      <section>
        <h2>Translation lab</h2>
        <p>Pick any seeded variant. Both raw payloads are fetched live from the fixtures, then run through each adapter.</p>
        <TranslationLab />
      </section>

      <section>
        <h2>Stock, normalized</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Shopper sees</th>
                <th>Contract</th>
                <th className="th-ledger">Ledger signal</th>
                <th className="th-parcel">Parcel signal</th>
              </tr>
            </thead>
            <tbody>
              {stockRows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, i) => (
                    <td key={i}>{i === 0 ? <strong>{cell}</strong> : <code>{cell}</code>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Prices follow the same idea: Ledger&apos;s <code>&quot;18.50&quot;</code> is parsed without floating point, Parcel&apos;s <code>1850</code> is already cents, and a
          compare-at price only counts as a sale when it is higher than the price (both providers echo it back otherwise).
        </p>
      </section>

      <section>
        <h2>Errors, normalized</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Situation</th>
                <th className="th-ledger">Ledger</th>
                <th className="th-parcel">Parcel</th>
                <th>CommerceError</th>
              </tr>
            </thead>
            <tbody>
              {errorRows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, i) => (
                    <td key={i}>{i === 0 ? <strong>{cell}</strong> : <code>{cell}</code>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>One stock race, two backends</h2>
        <p>
          This arms each fixture&apos;s stock-race flag and adds the same mug on both. The providers fail in completely different ways; the shopper reads the same
          retryable message, and the retry goes through.
        </p>
        <StockDuel />
      </section>

      <section>
        <h2>Fixture flags</h2>
        <p>
          Open the <strong>Wire tap</strong> (bottom right) to flip flags for the active backend while you shop, or start with them on via the URL:
        </p>
        <pre className="json">{`?provider=parcel&faults=parcel:stock
?faults=ledger:outage,latency=600
?faults=malformed`}</pre>
      </section>
    </div>
  );
}
