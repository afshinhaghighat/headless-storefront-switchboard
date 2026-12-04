import { z } from "zod";

/**
 * Money is always stored in minor units (cents) as an integer, with an
 * ISO 4217 currency code in upper case. Adapters must never hand the UI a
 * float or a provider-specific decimal string.
 */
export const MoneySchema = z.object({
  amount: z.number().int().nonnegative(),
  currency: z.string().regex(/^[A-Z]{3}$/, "ISO 4217 upper-case code"),
});
export type Money = z.infer<typeof MoneySchema>;

/**
 * Parses a decimal string such as "24.00", "24.5" or "1299" into minor units
 * without going through floating point, so "0.29" stays 29 and never 28.999…
 */
export function decimalToMinor(value: string, fractionDigits = 2): number {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Not a decimal amount: "${value}"`);
  }
  const [whole, fraction = ""] = trimmed.split(".");
  if (fraction.length > fractionDigits && /[1-9]/.test(fraction.slice(fractionDigits))) {
    throw new Error(`Amount "${value}" has more precision than ${fractionDigits} digits`);
  }
  const padded = (fraction + "0".repeat(fractionDigits)).slice(0, fractionDigits);
  return Number(whole) * 10 ** fractionDigits + Number(padded || "0");
}

export function money(amount: number, currency = "USD"): Money {
  return { amount, currency };
}

export function multiply(price: Money, quantity: number): Money {
  return { amount: price.amount * quantity, currency: price.currency };
}

export function sum(values: Money[], currency = "USD"): Money {
  return values.reduce<Money>(
    (total, value) => {
      if (value.currency !== total.currency) {
        throw new Error(`Cannot add ${value.currency} to ${total.currency}`);
      }
      return { amount: total.amount + value.amount, currency: total.currency };
    },
    { amount: 0, currency },
  );
}

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(value: Money, locale = "en-US"): string {
  const key = `${locale}:${value.currency}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: "currency", currency: value.currency });
    formatters.set(key, formatter);
  }
  return formatter.format(value.amount / 100);
}
