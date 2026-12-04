import { formatMoney, type Money } from "../commerce";

export function Price({ price, compareAt, size = "md" }: { price: Money; compareAt?: Money | null; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`price price-${size}`} data-testid="price">
      <span className={compareAt ? "price-now on-sale" : "price-now"}>{formatMoney(price)}</span>
      {compareAt && (
        <s className="price-was" aria-label={`was ${formatMoney(compareAt)}`}>
          {formatMoney(compareAt)}
        </s>
      )}
    </span>
  );
}

export function PriceRange({ min, max }: { min: Money; max: Money }) {
  return min.amount === max.amount ? (
    <span className="price-now">{formatMoney(min)}</span>
  ) : (
    <span className="price-now">
      {formatMoney(min)} <span className="muted">to</span> {formatMoney(max)}
    </span>
  );
}
