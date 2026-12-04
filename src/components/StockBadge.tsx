import type { StockState } from "../commerce";

export function stockLabel(stock: StockState): string {
  switch (stock.status) {
    case "in_stock":
      return "In stock";
    case "low_stock":
      return `Only ${stock.remaining} left`;
    case "backorder":
      return stock.shipsInDays ? `Backorder · ships in ${stock.shipsInDays} days` : "Backorder";
    case "sold_out":
      return "Sold out";
  }
}

export function StockBadge({ stock }: { stock: StockState }) {
  return (
    <span className={`badge stock-${stock.status}`} data-testid="stock">
      <span className="badge-dot" aria-hidden />
      {stockLabel(stock)}
    </span>
  );
}
