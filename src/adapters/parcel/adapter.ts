import type { z } from "zod";
import { CartLineInputSchema, err, type Cart, type CommerceError, type CommerceProvider, type Result } from "../../commerce";
import { contract, parseWith, sendTraced, summarize, type FetchLike, type WireResponse } from "../shared";
import { ParcelCartEnvelope, ParcelDeleteEnvelope, ParcelError, ParcelProductList } from "./schema";
import { translateParcelCart, translateParcelProduct } from "./translate";

export interface ParcelAdapterOptions {
  baseUrl?: string;
  fetch?: FetchLike;
}

export const PARCEL_DEFAULT_BASE = "https://parcel.example/store";

/**
 * Adapter for the REST-style "Parcel" commerce API.
 *
 * Translation notes:
 * - Errors are HTTP statuses: 404 → not_found, 409 insufficient_inventory →
 *   stock_conflict (with the `available` count Parcel includes), 5xx → unavailable.
 * - Deleting a line returns `{ deleted, parent }`, so the cart is read from `parent`.
 */
export function createParcelAdapter(options: ParcelAdapterOptions = {}): CommerceProvider {
  const base = options.baseUrl ?? PARCEL_DEFAULT_BASE;
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));

  function call<T>(
    operation: string,
    method: string,
    path: string,
    body: unknown,
    translate: (response: WireResponse) => Result<T>,
    context: { variantId?: string; resource?: "product" | "variant" | "cart" | "line" } = {},
  ): Promise<Result<T>> {
    return sendTraced({ provider: "parcel", operation, method, url: `${base}${path}`, body, fetch: doFetch }, (response) => {
      if (response.status >= 400) return err<T>(httpErrorToCommerce(response, context));
      return translate(response);
    });
  }

  const cartFrom = (schema: z.ZodType<{ cart: z.infer<typeof ParcelCartEnvelope>["cart"] }>, where: string) => (response: WireResponse): Result<Cart> => {
    const parsed = parseWith(schema, response.body, where);
    return parsed.ok ? contract.cart(translateParcelCart(parsed.value.cart)) : parsed;
  };

  return {
    id: "parcel",
    label: "Parcel",
    style: "REST · integer cents · HTTP 409s",

    listProducts: () =>
      call("GET /products", "GET", "/products", undefined, (response) => {
        const parsed = parseWith(ParcelProductList, response.body, "Parcel products");
        if (!parsed.ok) return parsed;
        return contract.summaries(parsed.value.products.map((product) => summarize(translateParcelProduct(product))));
      }),

    getProduct: (handle) =>
      call(
        "GET /products?handle",
        "GET",
        `/products?handle=${encodeURIComponent(handle)}`,
        undefined,
        (response) => {
          const parsed = parseWith(ParcelProductList, response.body, "Parcel product");
          if (!parsed.ok) return parsed;
          const [product] = parsed.value.products;
          if (!product) return err({ kind: "not_found", retryable: false, resource: "product", message: `No product "${handle}"` });
          return contract.product(translateParcelProduct(product));
        },
        { resource: "product" },
      ),

    createCart: () => call("POST /carts", "POST", "/carts", {}, cartFrom(ParcelCartEnvelope, "Parcel cart")),

    getCart: (cartId) =>
      call("GET /carts/:id", "GET", `/carts/${cartId}`, undefined, cartFrom(ParcelCartEnvelope, "Parcel cart"), { resource: "cart" }),

    addLine: async (cartId, input) => {
      const valid = CartLineInputSchema.safeParse(input);
      if (!valid.success) return err({ kind: "invalid_input", retryable: false, message: "Quantity must be between 1 and 99." });
      return call(
        "POST /carts/:id/line-items",
        "POST",
        `/carts/${cartId}/line-items`,
        { variant_id: input.variantId, quantity: input.quantity },
        cartFrom(ParcelCartEnvelope, "Parcel cart"),
        { variantId: input.variantId, resource: "cart" },
      );
    },

    updateLine: async (cartId, lineId, quantity) => {
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
        return err({ kind: "invalid_input", retryable: false, message: "Quantity must be between 0 and 99." });
      }
      return call(
        "POST /carts/:id/line-items/:line",
        "POST",
        `/carts/${cartId}/line-items/${lineId}`,
        { quantity },
        cartFrom(ParcelCartEnvelope, "Parcel cart"),
        { resource: "line" },
      );
    },

    removeLine: (cartId, lineId) =>
      call(
        "DELETE /carts/:id/line-items/:line",
        "DELETE",
        `/carts/${cartId}/line-items/${lineId}`,
        undefined,
        (response) => {
          const parsed = parseWith(ParcelDeleteEnvelope, response.body, "Parcel line delete");
          return parsed.ok ? contract.cart(translateParcelCart(parsed.value.parent)) : parsed;
        },
        { resource: "line" },
      ),
  };
}

function httpErrorToCommerce(
  response: WireResponse,
  context: { variantId?: string; resource?: "product" | "variant" | "cart" | "line" },
): CommerceError {
  const body = ParcelError.safeParse(response.body);
  const message = body.success ? body.data.message : `HTTP ${response.status}`;
  if (response.status === 409 && body.success && body.data.code === "insufficient_inventory") {
    const variantId = context.variantId ?? /variant_[a-z0-9_]+/.exec(message)?.[0] ?? "";
    return { kind: "stock_conflict", retryable: true, variantId, available: body.data.available ?? null, message };
  }
  if (response.status === 404) {
    const resource = message.startsWith("Variant") ? "variant" : message.startsWith("Line") ? "line" : (context.resource ?? "cart");
    return { kind: "not_found", retryable: false, resource, message };
  }
  if (response.status === 429) return { kind: "provider_unavailable", retryable: true, status: 429, message };
  return { kind: "invalid_input", retryable: false, message };
}
