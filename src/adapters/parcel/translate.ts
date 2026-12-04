import type { Cart, Money, Product, Variant } from "../../commerce";
import { isPurchasable, normalizeCompareAt, normalizeStock, priceRange } from "../shared";
import type { ParcelCart, ParcelProduct, ParcelVariant } from "./schema";

/** Pure functions from Parcel's wire format to the neutral contract. */

export const parcelMoney = (amount: number, currency: string): Money => ({ amount, currency: currency.toUpperCase() });

/** "/static/mug-thumb.webp" → "mug" */
export function artworkFromThumbnail(thumbnail: string | null): string {
  if (!thumbnail) return "placeholder";
  const file = thumbnail.split("/").pop() ?? "";
  return file.replace(/\.[a-z0-9]+$/i, "").replace(/-thumb$/, "") || "placeholder";
}

export function translateParcelVariant(variant: ParcelVariant): Variant {
  const { calculated_amount, original_amount, currency_code } = variant.calculated_price;
  const price = parcelMoney(calculated_amount, currency_code);
  const stock = normalizeStock({
    sellable: !variant.manage_inventory || variant.inventory_quantity > 0 || variant.allow_backorder,
    quantity: variant.manage_inventory ? variant.inventory_quantity : null,
    backorder: variant.allow_backorder,
    leadDays: variant.metadata?.lead_days ?? null,
  });
  return {
    id: variant.id,
    sku: variant.sku,
    title: variant.title,
    options: Object.fromEntries(variant.options.map((option) => [option.option.title, option.value])),
    price,
    compareAtPrice: normalizeCompareAt(price, original_amount === null ? null : parcelMoney(original_amount, currency_code)),
    stock,
    purchasable: isPurchasable(stock),
  };
}

export function translateParcelProduct(product: ParcelProduct): Product {
  const variants = product.variants.map(translateParcelVariant);
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    description: product.description ?? "",
    vendor: product.metadata?.vendor ?? "",
    artwork: artworkFromThumbnail(product.thumbnail),
    tags: product.tags.map((tag) => tag.value),
    options: product.options.map((option) => ({ name: option.title, values: option.values.map((value) => value.value) })),
    variants,
    priceRange: priceRange(variants.map((variant) => variant.price)),
  };
}

export function translateParcelCart(cart: ParcelCart): Cart {
  const currency = cart.currency_code;
  return {
    id: cart.id,
    itemCount: cart.items.reduce((total, item) => total + item.quantity, 0),
    subtotal: parcelMoney(cart.item_subtotal, currency),
    lines: cart.items.map((item) => ({
      id: item.id,
      variantId: item.variant_id,
      productHandle: item.product_handle,
      productTitle: item.product_title,
      variantTitle: item.variant_title,
      artwork: artworkFromThumbnail(item.thumbnail),
      options: item.variant_option_values ?? {},
      quantity: item.quantity,
      unitPrice: parcelMoney(item.unit_price, currency),
      lineTotal: parcelMoney(item.total, currency),
    })),
  };
}
