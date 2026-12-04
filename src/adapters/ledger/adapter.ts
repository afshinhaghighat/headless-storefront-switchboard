import { z } from "zod";
import { CartLineInputSchema, err, ok, type Cart, type CommerceError, type CommerceProvider, type Result } from "../../commerce";
import { contract, parseWith, sendTraced, summarize, type FetchLike, type WireResponse } from "../shared";
import { ledgerQueries, type LedgerOperation } from "./queries";
import { LedgerCartPayload, LedgerProduct, LedgerTopLevelErrors, type LedgerUserError } from "./schema";
import { translateLedgerCart, translateLedgerProduct } from "./translate";

export interface LedgerAdapterOptions {
  endpoint?: string;
  fetch?: FetchLike;
}

export const LEDGER_DEFAULT_ENDPOINT = "https://ledger.example/api/2026-10/graphql.json";

const ProductsData = z.object({ products: z.object({ edges: z.array(z.object({ node: LedgerProduct })) }) });
const ProductData = z.object({ product: LedgerProduct.nullable() });
const AvailabilityData = z.object({ node: z.object({ id: z.string(), quantityAvailable: z.number().int().nullable() }).nullable() });

/**
 * Adapter for the GraphQL-style "Ledger" storefront API.
 *
 * Translation notes:
 * - Throttling arrives as HTTP 200 with `errors[].extensions.code = THROTTLED`.
 * - Stock errors arrive as `userErrors` with code `MERCHANDISE_NOT_ENOUGH_STOCK`
 *   and no count, so the adapter asks for the variant's availability before
 *   reporting a `stock_conflict`.
 */
export function createLedgerAdapter(options: LedgerAdapterOptions = {}): CommerceProvider {
  const endpoint = options.endpoint ?? LEDGER_DEFAULT_ENDPOINT;
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));

  function call<T>(
    operation: LedgerOperation,
    variables: Record<string, unknown>,
    translate: (data: unknown) => Promise<Result<T>> | Result<T>,
  ): Promise<Result<T>> {
    return sendTraced(
      {
        provider: "ledger",
        operation,
        method: "POST",
        url: endpoint,
        body: { operationName: operation, query: ledgerQueries[operation], variables },
        fetch: doFetch,
      },
      (response: WireResponse) => {
        const top = LedgerTopLevelErrors.safeParse(response.body);
        if (top.success && top.data.errors.length > 0) {
          const throttled = top.data.errors.some((error) => error.extensions?.code === "THROTTLED");
          return err<T>({
            kind: "provider_unavailable",
            retryable: true,
            status: response.status,
            message: throttled ? "Ledger throttled the request" : top.data.errors[0].message,
          });
        }
        const data = (response.body as { data?: unknown } | null)?.data;
        return translate(data);
      },
    );
  }

  async function availability(variantId: string): Promise<number | null> {
    const result = await call("VariantAvailability", { id: variantId }, (data) => {
      const parsed = parseWith(AvailabilityData, data, "Ledger availability");
      return parsed.ok ? ok(parsed.value.node?.quantityAvailable ?? null) : parsed;
    });
    return result.ok && result.value !== null ? Math.max(result.value, 0) : null;
  }

  async function cartMutation(
    operation: "CartCreate" | "CartLinesAdd" | "CartLinesUpdate" | "CartLinesRemove",
    field: "cartCreate" | "cartLinesAdd" | "cartLinesUpdate" | "cartLinesRemove",
    variables: Record<string, unknown>,
    stockVariantId?: () => string | undefined,
  ): Promise<Result<Cart>> {
    let stockError: LedgerUserError | undefined;
    const result = await call(operation, variables, (data) => {
      const parsed = parseWith(z.object({ [field]: LedgerCartPayload }), data, `Ledger ${operation}`);
      if (!parsed.ok) return parsed;
      const payload = parsed.value[field] as z.infer<typeof LedgerCartPayload>;
      stockError = payload.userErrors.find((error) => error.code === "MERCHANDISE_NOT_ENOUGH_STOCK");
      const other = payload.userErrors.find((error) => error.code !== "MERCHANDISE_NOT_ENOUGH_STOCK");
      if (other) return err<Cart>(userErrorToCommerce(other));
      if (stockError) return err<Cart>({ kind: "stock_conflict", retryable: true, variantId: "", available: null, message: stockError.message });
      if (!payload.cart) return err<Cart>({ kind: "not_found", retryable: false, resource: "cart", message: "Cart not found" });
      return contract.cart(translateLedgerCart(payload.cart));
    });
    if (!result.ok && result.error.kind === "stock_conflict") {
      const variantId = stockVariantId?.() ?? "";
      return err({ ...result.error, variantId, available: variantId ? await availability(variantId) : null });
    }
    return result;
  }

  let lastCart: Cart | null = null;
  const remember = (result: Result<Cart>) => {
    if (result.ok) lastCart = result.value;
    return result;
  };

  return {
    id: "ledger",
    label: "Ledger",
    style: "GraphQL · decimal strings · userErrors",

    listProducts: () =>
      call("Products", {}, (data) => {
        const parsed = parseWith(ProductsData, data, "Ledger products");
        if (!parsed.ok) return parsed;
        return contract.summaries(parsed.value.products.edges.map((edge) => summarize(translateLedgerProduct(edge.node))));
      }),

    getProduct: (handle) =>
      call("ProductByHandle", { handle }, (data) => {
        const parsed = parseWith(ProductData, data, "Ledger product");
        if (!parsed.ok) return parsed;
        if (!parsed.value.product) return err({ kind: "not_found", retryable: false, resource: "product", message: `No product "${handle}"` });
        return contract.product(translateLedgerProduct(parsed.value.product));
      }),

    createCart: async () => remember(await cartMutation("CartCreate", "cartCreate", {})),

    getCart: async (cartId) =>
      remember(
        await call("Cart", { cartId }, (data) => {
          const parsed = parseWith(z.object({ cart: LedgerCartPayload.shape.cart }), data, "Ledger cart");
          if (!parsed.ok) return parsed;
          if (!parsed.value.cart) return err({ kind: "not_found", retryable: false, resource: "cart", message: "Cart not found" });
          return contract.cart(translateLedgerCart(parsed.value.cart));
        }),
      ),

    addLine: async (cartId, input) => {
      const valid = CartLineInputSchema.safeParse(input);
      if (!valid.success) return err({ kind: "invalid_input", retryable: false, message: "Quantity must be between 1 and 99." });
      return remember(
        await cartMutation("CartLinesAdd", "cartLinesAdd", { cartId, lines: [{ merchandiseId: input.variantId, quantity: input.quantity }] }, () => input.variantId),
      );
    },

    updateLine: async (cartId, lineId, quantity) => {
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
        return err({ kind: "invalid_input", retryable: false, message: "Quantity must be between 0 and 99." });
      }
      return remember(
        await cartMutation(
          "CartLinesUpdate",
          "cartLinesUpdate",
          { cartId, lines: [{ id: lineId, quantity }] },
          () => lastCart?.lines.find((line) => line.id === lineId)?.variantId,
        ),
      );
    },

    removeLine: async (cartId, lineId) => remember(await cartMutation("CartLinesRemove", "cartLinesRemove", { cartId, lineIds: [lineId] })),
  };
}

function userErrorToCommerce(error: LedgerUserError): CommerceError {
  const field = error.field?.join(".") ?? "";
  if (field === "cartId") return { kind: "not_found", retryable: false, resource: "cart", message: error.message };
  if (field.endsWith(".id")) return { kind: "not_found", retryable: false, resource: "line", message: error.message };
  if (field.endsWith("merchandiseId")) return { kind: "not_found", retryable: false, resource: "variant", message: error.message };
  return { kind: "invalid_input", retryable: false, message: error.message };
}
