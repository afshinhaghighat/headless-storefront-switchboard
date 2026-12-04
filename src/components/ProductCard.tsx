import Link from "next/link";
import type { ProductSummary } from "../commerce";
import { Artwork } from "./Artwork";
import { PriceRange } from "./Price";
import { colorFor } from "./swatches";

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <Link href={`/products/${product.handle}/`} className="product-card" data-testid={`product-card-${product.handle}`}>
      <div className="product-card-art">
        <Artwork kind={product.artwork} color={colorFor(undefined, product.artwork)} title={product.title} />
        <div className="product-card-flags">
          {product.onSale && <span className="flag flag-sale">Sale</span>}
          {!product.available && <span className="flag flag-out">Sold out</span>}
        </div>
      </div>
      <div className="product-card-body">
        <span className="product-card-vendor">{product.vendor}</span>
        <span className="product-card-title">{product.title}</span>
        <PriceRange min={product.priceRange.min} max={product.priceRange.max} />
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="product-card skeleton" aria-hidden>
      <div className="product-card-art" />
      <div className="product-card-body">
        <span className="skeleton-line short" />
        <span className="skeleton-line" />
        <span className="skeleton-line short" />
      </div>
    </div>
  );
}
