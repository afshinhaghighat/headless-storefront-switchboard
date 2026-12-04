import { HttpResponse, delay, http } from "msw";
import { consumeFault, getFaults } from "./faults";
import { findSeedProduct, findSeedVariant, seedCatalog, variantTitle, type SeedProduct, type SeedVariant } from "./seed";
import { addStoredLine, createStoredCart, getStoredCart, updateStoredLine, type StoredCart } from "./store";

/**
 * "Ledger" is a fixture of a GraphQL-style storefront API:
 * - prices are decimal strings with a currency code ("24.00", "USD")
 * - stock is `availableForSale` + a signed `quantityAvailable`
 * - compare-at prices are echoed even when nothing is on sale
 * - business errors come back as HTTP 200 with `userErrors`
 * - throttling comes back as HTTP 200 with a top-level `errors` array
 */
export const LEDGER_ENDPOINT = "https://ledger.example/api/2026-10/graphql.json";
const PROVIDER = "ledger";

const productGid = (index: number) => `gid://ledger/Product/${101 + index}`;
const variantGid = (productIndex: number, variantIndex: number) =>
  `gid://ledger/ProductVariant/${1000 + productIndex * 10 + variantIndex}`;

function variantIndexByGid(gid: string): { product: SeedProduct; variant: SeedVariant; p: number; v: number } | undefined {
  for (let p = 0; p < seedCatalog.length; p++) {
    const product = seedCatalog[p];
    for (let v = 0; v < product.variants.length; v++) {
      if (variantGid(p, v) === gid) return { product, variant: product.variants[v], p, v };
    }
  }
  return undefined;
}

function gidForSku(sku: string): string {
  for (let p = 0; p < seedCatalog.length; p++) {
    const v = seedCatalog[p].variants.findIndex((variant) => variant.sku === sku);
    if (v >= 0) return variantGid(p, v);
  }
  throw new Error(`Unknown SKU ${sku}`);
}

const decimal = (cents: number) => (cents / 100).toFixed(2);
const ledgerMoney = (cents: number) => ({ amount: decimal(cents), currencyCode: "USD" });

function renderVariant(product: SeedProduct, variant: SeedVariant, p: number, v: number) {
  const availableForSale = variant.inventory > 0 || variant.policy === "continue";
  return {
    id: variantGid(p, v),
    sku: variant.sku,
    title: variantTitle(variant),
    selectedOptions: Object.entries(variant.options).map(([name, value]) => ({ name, value })),
    price: ledgerMoney(variant.price),
    // Ledger quirk: compareAtPrice mirrors price when there is no sale.
    compareAtPrice: ledgerMoney(variant.compareAt ?? variant.price),
    availableForSale,
    quantityAvailable: variant.inventory,
    currentlyNotInStock: variant.inventory <= 0 && availableForSale,
    backorderLeadDays: variant.leadDays ? { value: String(variant.leadDays) } : null,
  };
}

function renderProduct(product: SeedProduct, p: number) {
  const prices = product.variants.map((variant) => variant.price);
  return {
    id: productGid(p),
    handle: product.handle,
    title: product.title,
    description: product.description,
    vendor: product.vendor,
    tags: product.tags,
    featuredImage: { url: `https://cdn.ledger.example/s/files/${product.artwork}.png`, altText: product.title },
    options: product.options.map((option) => ({ name: option.name, values: option.values })),
    priceRange: {
      minVariantPrice: ledgerMoney(Math.min(...prices)),
      maxVariantPrice: ledgerMoney(Math.max(...prices)),
    },
    variants: { edges: product.variants.map((variant, v) => ({ node: renderVariant(product, variant, p, v) })) },
  };
}

function renderCart(cart: StoredCart) {
  let subtotal = 0;
  let totalQuantity = 0;
  const edges = cart.lines.map((line) => {
    const found = findSeedVariant(line.sku)!;
    const p = seedCatalog.indexOf(found.product);
    const v = found.product.variants.indexOf(found.variant);
    subtotal += found.variant.price * line.quantity;
    totalQuantity += line.quantity;
    return {
      node: {
        id: `gid://ledger/CartLine/${line.lineId}`,
        quantity: line.quantity,
        merchandise: {
          ...renderVariant(found.product, found.variant, p, v),
          product: {
            handle: found.product.handle,
            title: found.product.title,
            featuredImage: { url: `https://cdn.ledger.example/s/files/${found.product.artwork}.png`, altText: null },
          },
        },
        cost: { totalAmount: ledgerMoney(found.variant.price * line.quantity) },
      },
    };
  });
  return {
    id: `gid://ledger/Cart/${cart.id}`,
    totalQuantity,
    cost: { subtotalAmount: ledgerMoney(subtotal) },
    lines: { edges },
  };
}

/** SKU of a variant that "just sold out" in a simulated race, for the follow-up availability query. */
let racedGid: string | null = null;

const storedId = (gid: string) => gid.split("/").pop() ?? "";

interface GraphQLBody {
  operationName?: string;
  query?: string;
  variables?: Record<string, unknown>;
}

function stockError(field: string[]) {
  return {
    code: "MERCHANDISE_NOT_ENOUGH_STOCK",
    field,
    message: "The requested quantity is not available.",
  };
}

export const ledgerHandlers = [
  http.post(LEDGER_ENDPOINT, async ({ request }) => {
    const faults = getFaults(PROVIDER);
    if (faults.latencyMs) await delay(faults.latencyMs);

    const body = (await request.json()) as GraphQLBody;
    const vars = body.variables ?? {};

    if (consumeFault(PROVIDER, "outageOnce")) {
      return HttpResponse.json({
        errors: [{ message: "Throttled", extensions: { code: "THROTTLED", cost: 1000, retryAfterMs: 2000 } }],
      });
    }

    switch (body.operationName) {
      case "Products": {
        return HttpResponse.json({
          data: { products: { edges: seedCatalog.map((product, p) => ({ node: renderProduct(product, p) })) } },
        });
      }
      case "ProductByHandle": {
        const handle = String(vars.handle ?? "");
        const product = findSeedProduct(handle);
        if (!product) return HttpResponse.json({ data: { product: null } });
        const rendered = renderProduct(product, seedCatalog.indexOf(product));
        if (consumeFault(PROVIDER, "malformedOnce")) {
          const broken = structuredClone(rendered) as Record<string, unknown>;
          // A partial outage upstream drops the price object entirely.
          (broken.variants as { edges: { node: Record<string, unknown> }[] }).edges[0].node.price = null;
          return HttpResponse.json({ data: { product: broken } });
        }
        return HttpResponse.json({ data: { product: rendered } });
      }
      case "VariantAvailability": {
        const gid = String(vars.id ?? "");
        const found = variantIndexByGid(gid);
        if (!found) return HttpResponse.json({ data: { node: null } });
        const quantityAvailable = racedGid === gid ? 0 : found.variant.inventory;
        racedGid = null;
        return HttpResponse.json({ data: { node: { id: gid, quantityAvailable } } });
      }
      case "CartCreate": {
        const cart = createStoredCart(PROVIDER, "c");
        return HttpResponse.json({ data: { cartCreate: { cart: renderCart(cart), userErrors: [] } } });
      }
      case "Cart": {
        const cart = getStoredCart(storedId(String(vars.cartId ?? "")));
        return HttpResponse.json({ data: { cart: cart ? renderCart(cart) : null } });
      }
      case "CartLinesAdd": {
        const cart = getStoredCart(storedId(String(vars.cartId ?? "")));
        if (!cart) {
          return HttpResponse.json({
            data: { cartLinesAdd: { cart: null, userErrors: [{ code: "INVALID", field: ["cartId"], message: "The specified cart does not exist." }] } },
          });
        }
        const [line] = (vars.lines as { merchandiseId: string; quantity: number }[]) ?? [];
        const found = line ? variantIndexByGid(line.merchandiseId) : undefined;
        if (!found) {
          return HttpResponse.json({
            data: { cartLinesAdd: { cart: renderCart(cart), userErrors: [{ code: "INVALID", field: ["lines", "0", "merchandiseId"], message: "The merchandise with id does not exist." }] } },
          });
        }
        if (consumeFault(PROVIDER, "stockConflictOnce")) {
          racedGid = line.merchandiseId;
          return HttpResponse.json({
            data: { cartLinesAdd: { cart: renderCart(cart), userErrors: [stockError(["lines", "0", "quantity"])] } },
          });
        }
        const check = addStoredLine(cart, found.variant.sku, line.quantity, "l");
        return HttpResponse.json({
          data: {
            cartLinesAdd: {
              cart: renderCart(cart),
              userErrors: check.ok ? [] : [stockError(["lines", "0", "quantity"])],
            },
          },
        });
      }
      case "CartLinesUpdate": {
        const cart = getStoredCart(storedId(String(vars.cartId ?? "")));
        const [line] = (vars.lines as { id: string; quantity: number }[]) ?? [];
        if (!cart || !line) {
          return HttpResponse.json({
            data: { cartLinesUpdate: { cart: null, userErrors: [{ code: "INVALID", field: ["cartId"], message: "The specified cart does not exist." }] } },
          });
        }
        const lineId = storedId(line.id);
        const stored = cart.lines.find((candidate) => candidate.lineId === lineId);
        if (stored && line.quantity > 0 && consumeFault(PROVIDER, "stockConflictOnce")) {
          racedGid = gidForSku(stored.sku);
          return HttpResponse.json({
            data: { cartLinesUpdate: { cart: renderCart(cart), userErrors: [stockError(["lines", "0", "quantity"])] } },
          });
        }
        const result = updateStoredLine(cart, lineId, line.quantity);
        const userErrors =
          result === "missing"
            ? [{ code: "INVALID", field: ["lines", "0", "id"], message: "The cart line does not exist." }]
            : result.ok
              ? []
              : [stockError(["lines", "0", "quantity"])];
        return HttpResponse.json({ data: { cartLinesUpdate: { cart: renderCart(cart), userErrors } } });
      }
      case "CartLinesRemove": {
        const cart = getStoredCart(storedId(String(vars.cartId ?? "")));
        if (!cart) {
          return HttpResponse.json({
            data: { cartLinesRemove: { cart: null, userErrors: [{ code: "INVALID", field: ["cartId"], message: "The specified cart does not exist." }] } },
          });
        }
        for (const id of (vars.lineIds as string[]) ?? []) updateStoredLine(cart, storedId(id), 0);
        return HttpResponse.json({ data: { cartLinesRemove: { cart: renderCart(cart), userErrors: [] } } });
      }
      default:
        return HttpResponse.json({ errors: [{ message: `Unknown operation ${body.operationName}` }] }, { status: 400 });
    }
  }),
];
