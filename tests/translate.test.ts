import { describe, expect, it } from "vitest";
import { normalizeCompareAt, normalizeStock } from "../src/adapters/shared";
import { artworkFromUrl, translateLedgerVariant } from "../src/adapters/ledger/translate";
import { artworkFromThumbnail, translateParcelVariant } from "../src/adapters/parcel/translate";
import { decimalToMinor, describeError, formatMoney } from "../src/commerce";

describe("decimalToMinor", () => {
  it.each([
    ["24.00", 2400],
    ["18.5", 1850],
    ["0.29", 29],
    ["1299", 129900],
    ["7.10", 710],
    ["3.000", 300],
  ])("parses %s to %i cents", (input, expected) => {
    expect(decimalToMinor(input)).toBe(expected);
  });

  it.each(["", "abc", "-1.00", "1,00", "2.345"])("rejects %j", (input) => {
    expect(() => decimalToMinor(input)).toThrow();
  });
});

describe("normalizeStock", () => {
  it.each([
    [{ sellable: true, quantity: 40, backorder: false, leadDays: null }, { status: "in_stock" }],
    [{ sellable: true, quantity: 5, backorder: false, leadDays: null }, { status: "low_stock", remaining: 5 }],
    [{ sellable: true, quantity: 1, backorder: true, leadDays: null }, { status: "low_stock", remaining: 1 }],
    [{ sellable: true, quantity: 0, backorder: true, leadDays: 10 }, { status: "backorder", shipsInDays: 10 }],
    [{ sellable: true, quantity: -3, backorder: true, leadDays: null }, { status: "backorder", shipsInDays: null }],
    [{ sellable: false, quantity: 0, backorder: false, leadDays: null }, { status: "sold_out" }],
    [{ sellable: false, quantity: 0, backorder: true, leadDays: 3 }, { status: "sold_out" }],
    [{ sellable: true, quantity: null, backorder: false, leadDays: null }, { status: "in_stock" }],
  ] as const)("%o → %o", (input, expected) => {
    expect(normalizeStock(input)).toEqual(expected);
  });
});

describe("normalizeCompareAt", () => {
  const price = { amount: 2400, currency: "USD" };
  it("keeps a higher compare-at price", () => expect(normalizeCompareAt(price, { amount: 3000, currency: "USD" })).toEqual({ amount: 3000, currency: "USD" }));
  it("drops an equal one", () => expect(normalizeCompareAt(price, { amount: 2400, currency: "USD" })).toBeNull());
  it("drops a zero", () => expect(normalizeCompareAt(price, { amount: 0, currency: "USD" })).toBeNull());
  it("drops another currency", () => expect(normalizeCompareAt(price, { amount: 9000, currency: "EUR" })).toBeNull());
  it("drops null", () => expect(normalizeCompareAt(price, null)).toBeNull());
});

describe("mapping examples", () => {
  it("translates a Ledger backorder variant", () => {
    const variant = translateLedgerVariant({
      id: "gid://ledger/ProductVariant/1021",
      sku: "TOTE-SND",
      title: "Sand",
      selectedOptions: [{ name: "Color", value: "Sand" }],
      price: { amount: "58.00", currencyCode: "USD" },
      compareAtPrice: { amount: "58.00", currencyCode: "USD" },
      availableForSale: true,
      quantityAvailable: 0,
      currentlyNotInStock: true,
      backorderLeadDays: { value: "14" },
    });
    expect(variant).toMatchObject({
      price: { amount: 5800, currency: "USD" },
      compareAtPrice: null,
      stock: { status: "backorder", shipsInDays: 14 },
      purchasable: true,
    });
  });

  it("translates the same variant from Parcel", () => {
    const variant = translateParcelVariant({
      id: "variant_tote_snd",
      sku: "TOTE-SND",
      title: "Sand",
      options: [{ value: "Sand", option: { title: "Color" } }],
      calculated_price: { calculated_amount: 5800, original_amount: 5800, currency_code: "usd" },
      manage_inventory: true,
      allow_backorder: true,
      inventory_quantity: 0,
      metadata: { lead_days: 14 },
    });
    expect(variant).toMatchObject({
      price: { amount: 5800, currency: "USD" },
      compareAtPrice: null,
      stock: { status: "backorder", shipsInDays: 14 },
      purchasable: true,
    });
  });

  it("derives artwork keys from each provider's image URLs", () => {
    expect(artworkFromUrl("https://cdn.ledger.example/s/files/mug.png")).toBe("mug");
    expect(artworkFromThumbnail("/static/mug-thumb.webp")).toBe("mug");
    expect(artworkFromThumbnail(null)).toBe("placeholder");
  });
});

describe("describeError", () => {
  it("uses the same copy for a stock conflict, whatever the provider", () => {
    const fromLedger = describeError({ kind: "stock_conflict", retryable: true, variantId: "gid://x", available: 0, message: "The requested quantity is not available." });
    const fromParcel = describeError({ kind: "stock_conflict", retryable: true, variantId: "variant_x", available: 0, message: "Variant variant_x does not have the required inventory" });
    expect(fromLedger).toEqual(fromParcel);
  });

  it("mentions the remaining count when there is one", () => {
    expect(describeError({ kind: "stock_conflict", retryable: true, variantId: "v", available: 3, message: "" }).detail).toContain("Only 3 left");
  });
});

describe("formatMoney", () => {
  it("formats minor units", () => expect(formatMoney({ amount: 1850, currency: "USD" })).toBe("$18.50"));
});
