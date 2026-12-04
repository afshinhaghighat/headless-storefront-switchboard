import { z } from "zod";

/** Zod schemas for Parcel's REST wire format: only the fields the adapter reads. */

export const ParcelPrice = z.object({
  calculated_amount: z.number().int(),
  original_amount: z.number().int().nullable(),
  currency_code: z.string(),
});

export const ParcelVariant = z.object({
  id: z.string(),
  sku: z.string(),
  title: z.string(),
  options: z.array(z.object({ value: z.string(), option: z.object({ title: z.string() }) })),
  calculated_price: ParcelPrice,
  manage_inventory: z.boolean(),
  allow_backorder: z.boolean(),
  inventory_quantity: z.number().int(),
  metadata: z.object({ lead_days: z.number().int().optional() }).passthrough().nullable(),
});
export type ParcelVariant = z.infer<typeof ParcelVariant>;

export const ParcelProduct = z.object({
  id: z.string(),
  handle: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  thumbnail: z.string().nullable(),
  metadata: z.object({ vendor: z.string().optional() }).passthrough().nullable(),
  tags: z.array(z.object({ value: z.string() })),
  options: z.array(z.object({ title: z.string(), values: z.array(z.object({ value: z.string() })) })),
  variants: z.array(ParcelVariant),
});
export type ParcelProduct = z.infer<typeof ParcelProduct>;

export const ParcelProductList = z.object({ products: z.array(ParcelProduct), count: z.number().int() });

export const ParcelCart = z.object({
  id: z.string(),
  currency_code: z.string(),
  items: z.array(
    z.object({
      id: z.string(),
      variant_id: z.string(),
      product_handle: z.string(),
      product_title: z.string(),
      variant_title: z.string(),
      variant_option_values: z.record(z.string(), z.string()).nullable(),
      thumbnail: z.string().nullable(),
      unit_price: z.number().int(),
      quantity: z.number().int(),
      total: z.number().int(),
    }),
  ),
  item_subtotal: z.number().int(),
});
export type ParcelCart = z.infer<typeof ParcelCart>;

export const ParcelCartEnvelope = z.object({ cart: ParcelCart });
export const ParcelDeleteEnvelope = z.object({ id: z.string(), deleted: z.boolean(), parent: ParcelCart });

export const ParcelError = z.object({
  type: z.string(),
  code: z.string().optional(),
  message: z.string(),
  available: z.number().int().optional(),
});
