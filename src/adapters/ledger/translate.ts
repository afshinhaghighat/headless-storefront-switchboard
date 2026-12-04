import { decimalToMinor, type Cart, type Money, type Product, type Variant } from "../../commerce";
import { isPurchasable, normalizeCompareAt, normalizeStock, priceRange } from "../shared";
import type { LedgerCart, LedgerProduct, LedgerVariant } from "./schema";

/** Pure functions from Ledger's wire format to the neutral contract. */

export function ledgerMoney(value: { amount: string; currencyCode: string }): Money {
  return { amount: decimalToMinor(value.amount), currency: value.currencyCode.toUpperCase() };
}

/** "https://cdn.ledger.example/s/files/mug.png" → "mug" */
export function artworkFromUrl(url: string | undefined): string {
  if (!url) return "placeholder";
  const file = url.split("/").pop() ?? "";
  return file.replace(/\.[a-z0-9]+$/i, "") || "placeholder";
}

export function translateLedgerVariant(variant: LedgerVariant): Variant {
  const price = ledgerMoney(variant.price);
  const stock = normalizeStock({
    sellable: variant.availableForSale,
    quantity: variant.quantityAvailable,
    // Ledger signals backorder as "for sale, but not in stock".
    backorder: variant.currentlyNotInStock,
    leadDays: variant.backorderLeadDays ? Number.parseInt(variant.backorderLeadDays.value, 10) || null : null,
  });
  return {
    id: variant.id,
    sku: variant.sku,
    title: variant.title,
    options: Object.fromEntries(variant.selectedOptions.map((option) => [option.name, option.value])),
    price,
    compareAtPrice: normalizeCompareAt(price, variant.compareAtPrice ? ledgerMoney(variant.compareAtPrice) : null),
    stock,
    purchasable: isPurchasable(stock),
  };
}

export function translateLedgerProduct(product: LedgerProduct): Product {
  const variants = product.variants.edges.map((edge) => translateLedgerVariant(edge.node));
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    description: product.description,
    vendor: product.vendor,
    artwork: artworkFromUrl(product.featuredImage?.url),
    tags: product.tags,
    options: product.options,
    variants,
    priceRange: priceRange(variants.map((variant) => variant.price)),
  };
}

export function translateLedgerCart(cart: LedgerCart): Cart {
  return {
    id: cart.id,
    itemCount: cart.totalQuantity,
    subtotal: ledgerMoney(cart.cost.subtotalAmount),
    lines: cart.lines.edges.map(({ node }) => ({
      id: node.id,
      variantId: node.merchandise.id,
      productHandle: node.merchandise.product.handle,
      productTitle: node.merchandise.product.title,
      variantTitle: node.merchandise.title,
      artwork: artworkFromUrl(node.merchandise.product.featuredImage?.url),
      options: Object.fromEntries(node.merchandise.selectedOptions.map((option) => [option.name, option.value])),
      quantity: node.quantity,
      unitPrice: ledgerMoney(node.merchandise.price),
      lineTotal: ledgerMoney(node.cost.totalAmount),
    })),
  };
}

