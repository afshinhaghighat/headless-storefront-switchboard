import { z } from "zod";

/** Zod schemas for Ledger's wire format: only the fields the adapter reads. */

export const LedgerMoney = z.object({
  amount: z.string(),
  currencyCode: z.string(),
});

export const LedgerVariant = z.object({
  id: z.string(),
  sku: z.string(),
  title: z.string(),
  selectedOptions: z.array(z.object({ name: z.string(), value: z.string() })),
  price: LedgerMoney,
  compareAtPrice: LedgerMoney.nullable(),
  availableForSale: z.boolean(),
  quantityAvailable: z.number().int().nullable(),
  currentlyNotInStock: z.boolean(),
  backorderLeadDays: z.object({ value: z.string() }).nullable(),
});
export type LedgerVariant = z.infer<typeof LedgerVariant>;

const LedgerImage = z.object({ url: z.string(), altText: z.string().nullable() }).nullable();

export const LedgerProduct = z.object({
  id: z.string(),
  handle: z.string(),
  title: z.string(),
  description: z.string(),
  vendor: z.string(),
  tags: z.array(z.string()),
  featuredImage: LedgerImage,
  options: z.array(z.object({ name: z.string(), values: z.array(z.string()) })),
  priceRange: z.object({ minVariantPrice: LedgerMoney, maxVariantPrice: LedgerMoney }),
  variants: z.object({ edges: z.array(z.object({ node: LedgerVariant })) }),
});
export type LedgerProduct = z.infer<typeof LedgerProduct>;

export const LedgerCart = z.object({
  id: z.string(),
  totalQuantity: z.number().int(),
  cost: z.object({ subtotalAmount: LedgerMoney }),
  lines: z.object({
    edges: z.array(
      z.object({
        node: z.object({
          id: z.string(),
          quantity: z.number().int(),
          merchandise: LedgerVariant.extend({
            product: z.object({ handle: z.string(), title: z.string(), featuredImage: LedgerImage }),
          }),
          cost: z.object({ totalAmount: LedgerMoney }),
        }),
      }),
    ),
  }),
});
export type LedgerCart = z.infer<typeof LedgerCart>;

export const LedgerUserError = z.object({
  code: z.string().nullable(),
  field: z.array(z.string()).nullable(),
  message: z.string(),
});
export type LedgerUserError = z.infer<typeof LedgerUserError>;

export const LedgerTopLevelErrors = z.object({
  errors: z.array(z.object({ message: z.string(), extensions: z.object({ code: z.string() }).partial().optional() })),
});

export const LedgerCartPayload = z.object({ cart: LedgerCart.nullable(), userErrors: z.array(LedgerUserError) });
