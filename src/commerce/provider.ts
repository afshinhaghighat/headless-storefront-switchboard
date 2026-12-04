import type { Cart, CartLineInput, Product, ProductSummary } from "./contract";
import type { Result } from "./errors";

export type ProviderId = "ledger" | "parcel";

/**
 * The interface every commerce backend implements. Methods never throw for
 * expected failures; they resolve to a `Result` carrying a `CommerceError`.
 */
export interface CommerceProvider {
  readonly id: ProviderId | (string & {});
  readonly label: string;
  /** One line describing the backend's API style, for the demo. */
  readonly style: string;

  listProducts(): Promise<Result<ProductSummary[]>>;
  getProduct(handle: string): Promise<Result<Product>>;

  createCart(): Promise<Result<Cart>>;
  getCart(cartId: string): Promise<Result<Cart>>;
  addLine(cartId: string, input: CartLineInput): Promise<Result<Cart>>;
  updateLine(cartId: string, lineId: string, quantity: number): Promise<Result<Cart>>;
  removeLine(cartId: string, lineId: string): Promise<Result<Cart>>;
}
