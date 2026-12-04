import type { z } from "zod";
import {
  CartSchema,
  LOW_STOCK_THRESHOLD,
  ProductSchema,
  ProductSummarySchema,
  emitTrace,
  err,
  ok,
  type CommerceError,
  type Money,
  type Product,
  type ProductSummary,
  type Result,
  type StockState,
} from "../commerce";

/**
 * Helpers every adapter shares. The point is that each translator only has to
 * answer "what does my provider mean?"; the rules for turning that meaning
 * into user-visible outcomes live here, once.
 */

export interface RawStock {
  /** Can the provider sell this variant at all right now? */
  sellable: boolean;
  /** Units on hand, or null when the provider doesn't track inventory. */
  quantity: number | null;
  /** Will the provider keep selling at zero? */
  backorder: boolean;
  leadDays: number | null;
}

export function normalizeStock(raw: RawStock): StockState {
  if (raw.quantity === null) return raw.sellable ? { status: "in_stock" } : { status: "sold_out" };
  if (raw.quantity > LOW_STOCK_THRESHOLD) return { status: "in_stock" };
  if (raw.quantity > 0) return { status: "low_stock", remaining: raw.quantity };
  if (raw.backorder && raw.sellable) return { status: "backorder", shipsInDays: raw.leadDays };
  return { status: "sold_out" };
}

export const isPurchasable = (stock: StockState) => stock.status !== "sold_out";

/** Providers disagree on "no sale": null, zero, or the same as the price. Only a higher value is a sale. */
export function normalizeCompareAt(price: Money, compareAt: Money | null | undefined): Money | null {
  if (!compareAt) return null;
  if (compareAt.currency !== price.currency) return null;
  return compareAt.amount > price.amount ? compareAt : null;
}

export function summarize(product: Product): ProductSummary {
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    vendor: product.vendor,
    artwork: product.artwork,
    tags: product.tags,
    priceRange: product.priceRange,
    available: product.variants.some((variant) => variant.purchasable),
    onSale: product.variants.some((variant) => variant.compareAtPrice !== null),
  };
}

export function priceRange(prices: Money[]): { min: Money; max: Money } {
  const sorted = [...prices].sort((a, b) => a.amount - b.amount);
  return { min: sorted[0], max: sorted[sorted.length - 1] };
}

function issuesOf(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
}

export function contractViolation(error: z.ZodError, where: string): CommerceError {
  return {
    kind: "contract_violation",
    retryable: false,
    issues: issuesOf(error),
    message: `${where} did not match the expected shape`,
  };
}

/** Validates provider output against its raw schema, then the translated value against the contract. */
export function parseWith<T>(schema: z.ZodType<T>, value: unknown, where: string): Result<T> {
  const parsed = schema.safeParse(value);
  return parsed.success ? ok(parsed.data) : err(contractViolation(parsed.error, where));
}

export const contract = {
  product: (value: unknown) => parseWith(ProductSchema, value, "Normalized product"),
  summaries: (value: unknown) => parseWith(ProductSummarySchema.array(), value, "Normalized catalog"),
  cart: (value: unknown) => parseWith(CartSchema, value, "Normalized cart"),
};

export interface WireResponse {
  status: number;
  body: unknown;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Sends one request and reports it to the wire tap. Network failures and
 * non-JSON bodies become `provider_unavailable`; callers handle HTTP statuses.
 */
export async function sendTraced<T>(
  options: {
    provider: string;
    operation: string;
    method: string;
    url: string;
    body?: unknown;
    fetch: FetchLike;
  },
  translate: (response: WireResponse) => Promise<Result<T>> | Result<T>,
): Promise<Result<T>> {
  const started = performance.now();
  let response: WireResponse | null = null;
  let result: Result<T>;
  try {
    const res = await options.fetch(options.url, {
      method: options.method,
      headers: options.body === undefined ? undefined : { "content-type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await res.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      /* keep text */
    }
    response = { status: res.status, body };
    if (res.status >= 500 || (typeof body === "string" && res.status >= 400)) {
      result = err({
        kind: "provider_unavailable",
        retryable: true,
        status: res.status,
        message: `${options.provider} answered HTTP ${res.status}`,
      });
    } else {
      result = await translate(response);
    }
  } catch (cause) {
    result = err({
      kind: "provider_unavailable",
      retryable: true,
      status: null,
      message: cause instanceof Error ? cause.message : "Network error",
    });
  }
  emitTrace({
    provider: options.provider,
    operation: options.operation,
    request: { method: options.method, url: options.url, body: options.body },
    response: response ?? { status: 0, body: "network error" },
    normalized: result.ok ? result.value : { error: result.error },
    ok: result.ok,
    durationMs: Math.round(performance.now() - started),
  });
  return result;
}
