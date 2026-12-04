import { z } from "zod";
import { MoneySchema } from "./money";

/**
 * The provider-neutral commerce contract.
 *
 * Every adapter translates its provider's wire format into these shapes, and
 * every shape is validated with Zod at the adapter boundary. The UI, the
 * query layer and the tests only ever see these types.
 */

/** Stock is a closed set of user-visible outcomes, not a provider's raw flags. */
export const StockStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("in_stock") }),
  z.object({ status: z.literal("low_stock"), remaining: z.number().int().positive() }),
  z.object({ status: z.literal("backorder"), shipsInDays: z.number().int().positive().nullable() }),
  z.object({ status: z.literal("sold_out") }),
]);
export type StockState = z.infer<typeof StockStateSchema>;

/** Shown as "low stock" when this many or fewer units are left. */
export const LOW_STOCK_THRESHOLD = 5;

export const OptionSchema = z.object({
  name: z.string().min(1),
  values: z.array(z.string().min(1)).min(1),
});
export type ProductOption = z.infer<typeof OptionSchema>;

export const VariantSchema = z.object({
  id: z.string().min(1),
  sku: z.string().min(1),
  title: z.string().min(1),
  /** Option name → value, e.g. { Color: "Moss", Size: "M" } */
  options: z.record(z.string(), z.string()),
  price: MoneySchema,
  /** Only set when it is higher than `price`, so the UI can show a sale. */
  compareAtPrice: MoneySchema.nullable(),
  stock: StockStateSchema,
  /** Can this variant be added to a cart right now? Derived from `stock`. */
  purchasable: z.boolean(),
});
export type Variant = z.infer<typeof VariantSchema>;

export const ProductSchema = z.object({
  id: z.string().min(1),
  handle: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  description: z.string(),
  vendor: z.string(),
  /** Illustration key used by the demo artwork. */
  artwork: z.string(),
  tags: z.array(z.string()),
  options: z.array(OptionSchema),
  variants: z.array(VariantSchema).min(1),
  priceRange: z.object({ min: MoneySchema, max: MoneySchema }),
});
export type Product = z.infer<typeof ProductSchema>;

export const ProductSummarySchema = ProductSchema.pick({
  id: true,
  handle: true,
  title: true,
  vendor: true,
  artwork: true,
  tags: true,
  priceRange: true,
}).extend({
  /** True when at least one variant is purchasable. */
  available: z.boolean(),
  onSale: z.boolean(),
});
export type ProductSummary = z.infer<typeof ProductSummarySchema>;

export const CartLineSchema = z.object({
  id: z.string().min(1),
  variantId: z.string().min(1),
  productHandle: z.string().min(1),
  productTitle: z.string().min(1),
  variantTitle: z.string().min(1),
  artwork: z.string(),
  options: z.record(z.string(), z.string()),
  quantity: z.number().int().positive(),
  unitPrice: MoneySchema,
  lineTotal: MoneySchema,
});
export type CartLine = z.infer<typeof CartLineSchema>;

export const CartSchema = z.object({
  id: z.string().min(1),
  lines: z.array(CartLineSchema),
  itemCount: z.number().int().nonnegative(),
  subtotal: MoneySchema,
});
export type Cart = z.infer<typeof CartSchema>;

export const CartLineInputSchema = z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().positive().max(99),
});
export type CartLineInput = z.infer<typeof CartLineInputSchema>;
