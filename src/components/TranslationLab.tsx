"use client";

import { useEffect, useMemo, useState } from "react";
import { getProvider, providers } from "../adapters/registry";
import { describeError, type CommerceError, type Product } from "../commerce";
import { setFaults } from "../fixtures/faults";
import { LEDGER_ENDPOINT, PARCEL_BASE } from "../fixtures/handlers";
import { ledgerQueries } from "../adapters/ledger/queries";
import { seedCatalog } from "../fixtures/seed";
import { StockBadge } from "./StockBadge";
import { Price } from "./Price";
import { Check } from "lucide-react";

async function rawLedger(handle: string) {
  const res = await fetch(LEDGER_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operationName: "ProductByHandle", query: ledgerQueries.ProductByHandle, variables: { handle } }),
  });
  return (await res.json()) as { data: { product: { variants: { edges: { node: Record<string, unknown> & { sku: string } }[] } } } };
}

async function rawParcel(handle: string) {
  const res = await fetch(`${PARCEL_BASE}/products?handle=${handle}`);
  return (await res.json()) as { products: { variants: (Record<string, unknown> & { sku: string })[] }[] };
}

const strip = (product: Product) => ({ ...product, id: undefined, variants: product.variants.map((variant) => ({ ...variant, id: undefined })) });

/**
 * Side-by-side translation: the same seeded variant as each provider sends
 * it, and the single normalized value both adapters produce.
 */
export function TranslationLab() {
  const [handle, setHandle] = useState("waxed-canvas-tote");
  const [sku, setSku] = useState("TOTE-SND");
  const [raw, setRaw] = useState<{ ledger: unknown; parcel: unknown } | null>(null);
  const [normalized, setNormalized] = useState<{ ledger: Product; parcel: Product } | null>(null);

  const seed = seedCatalog.find((product) => product.handle === handle)!;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [l, p, nl, np] = await Promise.all([
        rawLedger(handle),
        rawParcel(handle),
        getProvider("ledger").getProduct(handle),
        getProvider("parcel").getProduct(handle),
      ]);
      if (!alive) return;
      setRaw({
        ledger: l.data.product.variants.edges.find((edge) => edge.node.sku === sku)?.node,
        parcel: p.products[0]?.variants.find((variant) => variant.sku === sku),
      });
      if (nl.ok && np.ok) setNormalized({ ledger: nl.value, parcel: np.value });
    })();
    return () => {
      alive = false;
    };
  }, [handle, sku]);

  const same = useMemo(
    () => (normalized ? JSON.stringify(strip(normalized.ledger)) === JSON.stringify(strip(normalized.parcel)) : null),
    [normalized],
  );
  const variant = normalized?.ledger.variants.find((candidate) => candidate.sku === sku);
  const { id: _ignored, ...variantWithoutId } = variant ?? { id: "" };

  return (
    <div className="lab">
      <div className="lab-controls">
        <label>
          <span>Product</span>
          <select
            value={handle}
            onChange={(event) => {
              const next = seedCatalog.find((product) => product.handle === event.target.value)!;
              setHandle(next.handle);
              setSku(next.variants[0].sku);
            }}
          >
            {seedCatalog.map((product) => (
              <option key={product.handle} value={product.handle}>
                {product.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Variant</span>
          <select value={sku} onChange={(event) => setSku(event.target.value)}>
            {seed.variants.map((candidate) => (
              <option key={candidate.sku} value={candidate.sku}>
                {Object.values(candidate.options).join(" / ")} ({candidate.sku})
              </option>
            ))}
          </select>
        </label>
        {variant && (
          <div className="lab-outcome">
            <Price price={variant.price} compareAt={variant.compareAtPrice} />
            <StockBadge stock={variant.stock} />
          </div>
        )}
      </div>
      <div className="lab-cols">
        <section className="lab-col lab-ledger">
          <h3>
            Ledger sends <span className="chip">GraphQL</span>
          </h3>
          <pre className="json">{JSON.stringify(raw?.ledger ?? null, null, 2)}</pre>
        </section>
        <section className="lab-col lab-parcel">
          <h3>
            Parcel sends <span className="chip">REST</span>
          </h3>
          <pre className="json">{JSON.stringify(raw?.parcel ?? null, null, 2)}</pre>
        </section>
        <section className="lab-col lab-normal">
          <h3>
            Storefront gets{" "}
            {same !== null && (
              <span className={`chip ${same ? "chip-ok" : "chip-err"}`} data-testid="lab-match">
                {same ? "identical from both" : "mismatch"}
              </span>
            )}
          </h3>
          <pre className="json">{JSON.stringify(variant ? variantWithoutId : null, null, 2)}</pre>
        </section>
      </div>
    </div>
  );
}

interface DuelResult {
  provider: string;
  label: string;
  error: CommerceError | null;
  retried: boolean | null;
}

/**
 * Arms the stock-race flag on both fixtures, adds the same item on both
 * providers, and shows the message each storefront would render.
 */
export function StockDuel() {
  const [results, setResults] = useState<DuelResult[] | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    const next: DuelResult[] = [];
    for (const info of providers) {
      const provider = getProvider(info.id);
      const product = await provider.getProduct("enamel-camp-mug");
      const cart = await provider.createCart();
      if (!product.ok || !cart.ok) continue;
      setFaults(info.id, { stockConflictOnce: true });
      const failed = await provider.addLine(cart.value.id, { variantId: product.value.variants[0].id, quantity: 1 });
      const retried = failed.ok ? null : (await provider.addLine(cart.value.id, { variantId: product.value.variants[0].id, quantity: 1 })).ok;
      next.push({ provider: info.id, label: info.label, error: failed.ok ? null : failed.error, retried });
    }
    setResults(next);
    setRunning(false);
  };

  return (
    <div className="duel">
      <button type="button" className="btn btn-primary" onClick={run} disabled={running} data-testid="duel-run">
        {running ? "Racing…" : "Race both backends"}
      </button>
      <div className="duel-cols">
        {(results ?? providers.map((info) => ({ provider: info.id, label: info.label, error: null, retried: null }))).map((result) => {
          const copy = result.error ? describeError(result.error) : null;
          return (
            <div key={result.provider} className={`duel-card duel-${result.provider}`} data-testid={`duel-${result.provider}`}>
              <span className="duel-provider">{result.label}</span>
              {copy ? (
                <>
                  <strong data-testid="duel-title">{copy.title}</strong>
                  <p data-testid="duel-detail">{copy.detail}</p>
                  <p className="muted small">
                    <code>{result.error!.kind}</code> · retryable: <code>{String(result.error!.retryable)}</code> · retry{" "}
                    {result.retried ? (
                      <>
                        succeeded <Check size={13} strokeWidth={3} aria-hidden className="inline-icon" />
                      </>
                    ) : (
                      "failed"
                    )}
                  </p>
                  <p className="muted small">
                    Provider said: <q>{result.error!.message}</q>
                  </p>
                </>
              ) : (
                <p className="muted">Waiting for a race…</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
