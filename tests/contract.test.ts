import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { createLedgerAdapter, createParcelAdapter } from "../src/adapters/registry";
import { CartSchema, ProductSchema, type CommerceProvider, type Product, type Result } from "../src/commerce";
import { setFaults } from "../src/fixtures/faults";
import { LEDGER_ENDPOINT, PARCEL_BASE } from "../src/fixtures/handlers";
import { seedCatalog } from "../src/fixtures/seed";
import { server } from "./setup";

/**
 * The contract suite. Every adapter must pass exactly the same assertions;
 * a third adapter joins by adding one entry to `adapters`.
 */
const adapters: { name: string; create: () => CommerceProvider; outage: () => void }[] = [
  {
    name: "ledger",
    create: () => createLedgerAdapter(),
    outage: () => server.use(http.post(LEDGER_ENDPOINT, () => HttpResponse.error())),
  },
  {
    name: "parcel",
    create: () => createParcelAdapter(),
    outage: () => server.use(http.get(`${PARCEL_BASE}/products`, () => HttpResponse.error())),
  },
];

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`Expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

const byOptions = (product: Product, options: Record<string, string>) =>
  product.variants.find((variant) => Object.entries(options).every(([key, value]) => variant.options[key] === value))!;

describe.each(adapters)("$name adapter honours the commerce contract", ({ name, create, outage }) => {
  it("lists every seeded product with normalized price ranges", async () => {
    const products = unwrap(await create().listProducts());
    expect(products.map((product) => product.handle)).toEqual(seedCatalog.map((product) => product.handle));
    const mug = products.find((product) => product.handle === "enamel-camp-mug")!;
    expect(mug.priceRange).toEqual({ min: { amount: 1900, currency: "USD" }, max: { amount: 2400, currency: "USD" } });
    expect(mug.onSale).toBe(true);
    expect(products.find((product) => product.handle === "merino-watch-cap")!.onSale).toBe(false);
    expect(products.find((product) => product.handle === "linen-work-apron")!.available).toBe(false);
  });

  it("returns products that satisfy the Zod contract", async () => {
    for (const seed of seedCatalog) {
      const product = unwrap(await create().getProduct(seed.handle));
      expect(() => ProductSchema.parse(product)).not.toThrow();
      expect(product.variants).toHaveLength(seed.variants.length);
      expect(product.artwork).toBe(seed.artwork);
    }
  });

  it("parses decimal and integer prices to the same minor units", async () => {
    const notebooks = unwrap(await create().getProduct("field-notebook-trio"));
    expect(notebooks.variants[0].price).toEqual({ amount: 1850, currency: "USD" });
    expect(notebooks.variants[0].compareAtPrice).toEqual({ amount: 2200, currency: "USD" });
  });

  it("drops compare-at prices that are not a real discount", async () => {
    const mug = unwrap(await create().getProduct("enamel-camp-mug"));
    expect(byOptions(mug, { Color: "Sea Glass" }).compareAtPrice).toBeNull();
    expect(byOptions(mug, { Color: "Ember" }).compareAtPrice).toEqual({ amount: 2400, currency: "USD" });
  });

  it("normalizes every stock state to the same user-visible outcome", async () => {
    const provider = create();
    const mug = unwrap(await provider.getProduct("enamel-camp-mug"));
    const cap = unwrap(await provider.getProduct("merino-watch-cap"));
    const tote = unwrap(await provider.getProduct("waxed-canvas-tote"));
    expect(byOptions(mug, { Color: "Sea Glass" }).stock).toEqual({ status: "in_stock" });
    expect(byOptions(mug, { Color: "Chalk" }).stock).toEqual({ status: "low_stock", remaining: 3 });
    expect(byOptions(cap, { Color: "Navy", Size: "L" }).stock).toEqual({ status: "sold_out" });
    expect(byOptions(cap, { Color: "Navy", Size: "L" }).purchasable).toBe(false);
    expect(byOptions(tote, { Color: "Sand" }).stock).toEqual({ status: "backorder", shipsInDays: 14 });
    expect(byOptions(tote, { Color: "Sand" }).purchasable).toBe(true);
  });

  it("reports option combinations the provider doesn't offer by omitting them", async () => {
    const cap = unwrap(await create().getProduct("merino-watch-cap"));
    expect(byOptions(cap, { Color: "Rust", Size: "S" })).toBeUndefined();
    expect(byOptions(cap, { Color: "Rust", Size: "M" }).price.amount).toBe(3600);
  });

  it("returns not_found for an unknown handle", async () => {
    const result = await create().getProduct("does-not-exist");
    expect(result).toMatchObject({ ok: false, error: { kind: "not_found", resource: "product", retryable: false } });
  });

  it("adds, updates and removes cart lines with consistent totals", async () => {
    const provider = create();
    const mug = unwrap(await provider.getProduct("enamel-camp-mug"));
    const tote = unwrap(await provider.getProduct("waxed-canvas-tote"));
    let cart = unwrap(await provider.createCart());
    expect(cart).toMatchObject({ itemCount: 0, lines: [], subtotal: { amount: 0, currency: "USD" } });

    cart = unwrap(await provider.addLine(cart.id, { variantId: byOptions(mug, { Color: "Ember" }).id, quantity: 2 }));
    cart = unwrap(await provider.addLine(cart.id, { variantId: byOptions(tote, { Color: "Sand" }).id, quantity: 1 }));
    expect(cart.itemCount).toBe(3);
    expect(cart.subtotal).toEqual({ amount: 1900 * 2 + 5800, currency: "USD" });
    expect(() => CartSchema.parse(cart)).not.toThrow();

    const mugLine = cart.lines.find((line) => line.productHandle === "enamel-camp-mug")!;
    expect(mugLine).toMatchObject({ variantTitle: "Ember", options: { Color: "Ember" }, artwork: "mug" });
    cart = unwrap(await provider.updateLine(cart.id, mugLine.id, 4));
    expect(cart.lines.find((line) => line.id === mugLine.id)!.lineTotal).toEqual({ amount: 7600, currency: "USD" });

    cart = unwrap(await provider.removeLine(cart.id, mugLine.id));
    expect(cart.lines).toHaveLength(1);
    expect(cart.subtotal.amount).toBe(5800);

    const reread = unwrap(await provider.getCart(cart.id));
    expect(reread).toEqual(cart);
  });

  it("merges a repeated add into one line", async () => {
    const provider = create();
    const mug = unwrap(await provider.getProduct("enamel-camp-mug"));
    const variantId = byOptions(mug, { Color: "Sea Glass" }).id;
    const cart = unwrap(await provider.createCart());
    await provider.addLine(cart.id, { variantId, quantity: 1 });
    const after = unwrap(await provider.addLine(cart.id, { variantId, quantity: 2 }));
    expect(after.lines).toHaveLength(1);
    expect(after.lines[0].quantity).toBe(3);
  });

  it("turns a real stock shortage into a retryable stock_conflict with the count left", async () => {
    const provider = create();
    const mug = unwrap(await provider.getProduct("enamel-camp-mug"));
    const chalk = byOptions(mug, { Color: "Chalk" });
    const cart = unwrap(await provider.createCart());
    const result = await provider.addLine(cart.id, { variantId: chalk.id, quantity: 4 });
    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ kind: "stock_conflict", retryable: true, variantId: chalk.id, available: 3 }),
    });
    expect(unwrap(await provider.getCart(cart.id)).itemCount).toBe(0);
  });

  it("turns the provider-specific stock error fixture into the same retryable error, and the retry succeeds", async () => {
    const provider = create();
    const mug = unwrap(await provider.getProduct("enamel-camp-mug"));
    const variantId = byOptions(mug, { Color: "Sea Glass" }).id;
    const cart = unwrap(await provider.createCart());
    setFaults(name, { stockConflictOnce: true });
    const failed = await provider.addLine(cart.id, { variantId, quantity: 1 });
    expect(failed).toEqual({
      ok: false,
      error: expect.objectContaining({ kind: "stock_conflict", retryable: true, variantId, available: 0 }),
    });
    const retried = unwrap(await provider.addLine(cart.id, { variantId, quantity: 1 }));
    expect(retried.itemCount).toBe(1);
  });

  it("reports a stock conflict on quantity updates too", async () => {
    const provider = create();
    const mug = unwrap(await provider.getProduct("enamel-camp-mug"));
    const chalk = byOptions(mug, { Color: "Chalk" });
    let cart = unwrap(await provider.createCart());
    cart = unwrap(await provider.addLine(cart.id, { variantId: chalk.id, quantity: 2 }));
    const result = await provider.updateLine(cart.id, cart.lines[0].id, 5);
    expect(result).toMatchObject({ ok: false, error: { kind: "stock_conflict", variantId: chalk.id, available: 3 } });
  });

  it("maps throttling or 5xx to a retryable provider_unavailable", async () => {
    const provider = create();
    setFaults(name, { outageOnce: true });
    const failed = await provider.listProducts();
    expect(failed).toMatchObject({ ok: false, error: { kind: "provider_unavailable", retryable: true } });
    expect((await provider.listProducts()).ok).toBe(true);
  });

  it("maps network failures to provider_unavailable", async () => {
    outage();
    const result = await create().listProducts();
    expect(result).toMatchObject({ ok: false, error: { kind: "provider_unavailable", retryable: true, status: null } });
  });

  it("refuses malformed provider data with a contract_violation instead of guessing", async () => {
    setFaults(name, { malformedOnce: true });
    const result = await create().getProduct("enamel-camp-mug");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("contract_violation");
      expect(result.error.retryable).toBe(false);
    }
  });

  it("rejects invalid quantities before calling the provider", async () => {
    const provider = create();
    const cart = unwrap(await provider.createCart());
    expect(await provider.addLine(cart.id, { variantId: "x", quantity: 0 })).toMatchObject({ ok: false, error: { kind: "invalid_input" } });
    expect(await provider.updateLine(cart.id, "x", 120)).toMatchObject({ ok: false, error: { kind: "invalid_input" } });
  });

  it("returns not_found for an unknown cart", async () => {
    const result = await create().getCart(name === "ledger" ? "gid://ledger/Cart/nope" : "cart_nope");
    expect(result).toMatchObject({ ok: false, error: { kind: "not_found", resource: "cart" } });
  });
});

describe("both adapters produce identical storefront data", () => {
  it("normalizes every product to the same prices, stock and options", async () => {
    const [ledger, parcel] = [createLedgerAdapter(), createParcelAdapter()];
    for (const seed of seedCatalog) {
      const a = unwrap(await ledger.getProduct(seed.handle));
      const b = unwrap(await parcel.getProduct(seed.handle));
      const strip = (product: Product) => ({
        ...product,
        id: undefined,
        variants: product.variants.map((variant) => ({ ...variant, id: undefined })),
      });
      expect(strip(a)).toEqual(strip(b));
    }
  });
});
