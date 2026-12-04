import { HttpResponse, delay, http } from "msw";
import { consumeFault, getFaults } from "./faults";
import { findSeedProduct, findSeedVariant, seedCatalog, variantTitle, type SeedProduct, type SeedVariant } from "./seed";
import { addStoredLine, createStoredCart, getStoredCart, updateStoredLine, type StoredCart } from "./store";

/**
 * "Parcel" is a fixture of a REST commerce API:
 * - prices are integer cents with a lower-case currency ("usd")
 * - stock is `manage_inventory` + `allow_backorder` + `inventory_quantity`
 * - `original_amount` equals `calculated_amount` when nothing is on sale
 * - business errors use HTTP status codes (404, 409) with a JSON body
 * - deleting a line returns `{ deleted, parent }` instead of the cart
 */
export const PARCEL_BASE = "https://parcel.example/store";
const PROVIDER = "parcel";

const productId = (product: SeedProduct) => `prod_${product.handle.replace(/-/g, "_")}`;
export const parcelVariantId = (sku: string) => `variant_${sku.toLowerCase().replace(/-/g, "_")}`;

function skuForVariantId(id: string): string | undefined {
  for (const product of seedCatalog) {
    for (const variant of product.variants) if (parcelVariantId(variant.sku) === id) return variant.sku;
  }
  return undefined;
}

function renderVariant(variant: SeedVariant) {
  return {
    id: parcelVariantId(variant.sku),
    sku: variant.sku,
    title: variantTitle(variant),
    options: Object.entries(variant.options).map(([title, value]) => ({ value, option: { title } })),
    calculated_price: {
      calculated_amount: variant.price,
      original_amount: variant.compareAt ?? variant.price,
      currency_code: "usd",
    },
    manage_inventory: true,
    allow_backorder: variant.policy === "continue",
    inventory_quantity: Math.max(variant.inventory, 0),
    metadata: variant.leadDays ? { lead_days: variant.leadDays } : {},
  };
}

function renderProduct(product: SeedProduct) {
  return {
    id: productId(product),
    handle: product.handle,
    title: product.title,
    description: product.description,
    thumbnail: `/static/${product.artwork}-thumb.webp`,
    metadata: { vendor: product.vendor },
    tags: product.tags.map((value) => ({ id: `ptag_${value}`, value })),
    options: product.options.map((option) => ({
      id: `opt_${option.name.toLowerCase()}`,
      title: option.name,
      values: option.values.map((value) => ({ value })),
    })),
    variants: product.variants.map(renderVariant),
  };
}

function renderCart(cart: StoredCart) {
  const items = cart.lines.map((line) => {
    const found = findSeedVariant(line.sku)!;
    return {
      id: `cali_${line.lineId}`,
      variant_id: parcelVariantId(line.sku),
      product_handle: found.product.handle,
      product_title: found.product.title,
      variant_title: variantTitle(found.variant),
      variant_option_values: found.variant.options,
      thumbnail: `/static/${found.product.artwork}-thumb.webp`,
      unit_price: found.variant.price,
      quantity: line.quantity,
      total: found.variant.price * line.quantity,
    };
  });
  return {
    id: `cart_${cart.id}`,
    currency_code: "usd",
    items,
    item_subtotal: items.reduce((total, item) => total + item.total, 0),
  };
}

const storedId = (id: string) => id.replace(/^(cart|cali)_/, "");

async function guard(): Promise<Response | null> {
  const faults = getFaults(PROVIDER);
  if (faults.latencyMs) await delay(faults.latencyMs);
  if (consumeFault(PROVIDER, "outageOnce")) {
    return HttpResponse.json({ type: "unexpected_state", message: "Upstream timeout" }, { status: 503 });
  }
  return null;
}

const notFound = (message: string) => HttpResponse.json({ type: "not_found", message }, { status: 404 });
const insufficient = (variantId: string, available: number) =>
  HttpResponse.json(
    {
      type: "not_allowed",
      code: "insufficient_inventory",
      message: `Variant ${variantId} does not have the required inventory`,
      available,
    },
    { status: 409 },
  );

export const parcelHandlers = [
  http.get(`${PARCEL_BASE}/products`, async ({ request }) => {
    const blocked = await guard();
    if (blocked) return blocked;
    const handle = new URL(request.url).searchParams.get("handle");
    if (handle) {
      const product = findSeedProduct(handle);
      if (!product) return HttpResponse.json({ products: [], count: 0 });
      const rendered = renderProduct(product);
      if (consumeFault(PROVIDER, "malformedOnce")) {
        const broken = structuredClone(rendered) as Record<string, unknown>;
        delete (broken.variants as Record<string, unknown>[])[0].calculated_price;
        return HttpResponse.json({ products: [broken], count: 1 });
      }
      return HttpResponse.json({ products: [rendered], count: 1 });
    }
    return HttpResponse.json({ products: seedCatalog.map(renderProduct), count: seedCatalog.length });
  }),

  http.post(`${PARCEL_BASE}/carts`, async () => {
    const blocked = await guard();
    if (blocked) return blocked;
    return HttpResponse.json({ cart: renderCart(createStoredCart(PROVIDER, "p")) }, { status: 201 });
  }),

  http.get(`${PARCEL_BASE}/carts/:cartId`, async ({ params }) => {
    const blocked = await guard();
    if (blocked) return blocked;
    const cart = getStoredCart(storedId(String(params.cartId)));
    return cart ? HttpResponse.json({ cart: renderCart(cart) }) : notFound("Cart not found");
  }),

  http.post(`${PARCEL_BASE}/carts/:cartId/line-items`, async ({ params, request }) => {
    const blocked = await guard();
    if (blocked) return blocked;
    const cart = getStoredCart(storedId(String(params.cartId)));
    if (!cart) return notFound("Cart not found");
    const body = (await request.json()) as { variant_id: string; quantity: number };
    const sku = skuForVariantId(body.variant_id);
    if (!sku) return notFound(`Variant ${body.variant_id} not found`);
    if (consumeFault(PROVIDER, "stockConflictOnce")) return insufficient(body.variant_id, 0);
    const check = addStoredLine(cart, sku, body.quantity, "i");
    if (!check.ok) return insufficient(body.variant_id, check.available);
    return HttpResponse.json({ cart: renderCart(cart) });
  }),

  http.post(`${PARCEL_BASE}/carts/:cartId/line-items/:lineId`, async ({ params, request }) => {
    const blocked = await guard();
    if (blocked) return blocked;
    const cart = getStoredCart(storedId(String(params.cartId)));
    if (!cart) return notFound("Cart not found");
    const body = (await request.json()) as { quantity: number };
    const lineId = storedId(String(params.lineId));
    const line = cart.lines.find((candidate) => candidate.lineId === lineId);
    if (!line) return notFound("Line item not found");
    if (body.quantity > 0 && consumeFault(PROVIDER, "stockConflictOnce")) {
      return insufficient(parcelVariantId(line.sku), 0);
    }
    const result = updateStoredLine(cart, lineId, body.quantity);
    if (result === "missing") return notFound("Line item not found");
    if (!result.ok) return insufficient(parcelVariantId(line.sku), result.available);
    return HttpResponse.json({ cart: renderCart(cart) });
  }),

  http.delete(`${PARCEL_BASE}/carts/:cartId/line-items/:lineId`, async ({ params }) => {
    const blocked = await guard();
    if (blocked) return blocked;
    const cart = getStoredCart(storedId(String(params.cartId)));
    if (!cart) return notFound("Cart not found");
    const lineId = String(params.lineId);
    const result = updateStoredLine(cart, storedId(lineId), 0);
    if (result === "missing") return notFound("Line item not found");
    return HttpResponse.json({ id: lineId, object: "line-item", deleted: true, parent: renderCart(cart) });
  }),
];
