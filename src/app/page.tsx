"use client";

import Link from "next/link";
import { describeError } from "../commerce";
import { ProductCard, ProductCardSkeleton } from "../components/ProductCard";
import { Switchboard } from "../components/Switchboard";
import { ErrorNotice } from "../components/ErrorNotice";
import { useProducts } from "../query/hooks";
import { useCommerce } from "../query/provider-context";
import { ArrowRight } from "lucide-react";

export default function CatalogPage() {
  const { info } = useCommerce();
  const products = useProducts();
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Headless Storefront Switchboard</p>
          <h1>
            One storefront.
            <br />
            <em>Two backends.</em> Same shop.
          </h1>
          <p className="lede">
            Every product, price and stock badge below comes from <strong className={`ink-${info.accent}`}>{info.label}</strong>. Re-plug
            the cable and the same screens run on a completely different commerce API, through one provider-neutral contract.
          </p>
          <div className="hero-actions">
            <Link href="/products/merino-watch-cap/" className="btn btn-primary">
              Try a tricky product
            </Link>
            <Link href="/how-it-works/" className="btn btn-ghost">
              See the translation
            </Link>
          </div>
        </div>
        <div className="hero-board">
          <Switchboard />
          <ul className="hero-facts">
            <li>
              <span>Prices</span>
              <code>{info.id === "ledger" ? '"24.00" + "USD"' : "2400 + \"usd\""}</code>
              <ArrowRight className="arrow" size={18} strokeWidth={2.5} aria-hidden />
              <code>{`{ amount: 2400, currency: "USD" }`}</code>
            </li>
            <li>
              <span>Stock</span>
              <code>{info.id === "ledger" ? "availableForSale, quantityAvailable" : "allow_backorder, inventory_quantity"}</code>
              <ArrowRight className="arrow" size={18} strokeWidth={2.5} aria-hidden />
              <code>in_stock · low_stock · backorder · sold_out</code>
            </li>
            <li>
              <span>Errors</span>
              <code>{info.id === "ledger" ? "200 + userErrors[NOT_ENOUGH_STOCK]" : "409 insufficient_inventory"}</code>
              <ArrowRight className="arrow" size={18} strokeWidth={2.5} aria-hidden />
              <code>stock_conflict (retryable)</code>
            </li>
          </ul>
        </div>
      </section>

      <section className="catalog" aria-labelledby="catalog-title">
        <div className="section-head">
          <h2 id="catalog-title">The goods</h2>
          <p className="muted">Six products seeded with sales, low stock, a backorder, sold-out variants and one combination that isn&apos;t made.</p>
        </div>
        {products.status === "error" && !products.data ? (
          <ErrorNotice error={products.error} onRetry={products.refetch} />
        ) : (
          <div className="product-grid" data-testid="catalog" aria-busy={!products.data}>
            {products.data
              ? products.data.map((product) => <ProductCard key={product.id} product={product} />)
              : Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
          </div>
        )}
        {products.status === "error" && products.data && (
          <p className="muted small">Showing the last good catalog. {describeError(products.error).title}.</p>
        )}
      </section>
    </>
  );
}
