/**
 * Every provider failure becomes one of these. The UI decides what to show
 * from `kind` and `retryable` alone; it never inspects provider error codes.
 */
export type CommerceError =
  | {
      kind: "stock_conflict";
      retryable: true;
      variantId: string;
      /** Units the provider says are left, when it tells us. */
      available: number | null;
      message: string;
    }
  | { kind: "not_found"; retryable: false; resource: "product" | "variant" | "cart" | "line"; message: string }
  | { kind: "invalid_input"; retryable: false; message: string }
  | { kind: "provider_unavailable"; retryable: true; status: number | null; message: string }
  | { kind: "contract_violation"; retryable: false; issues: string[]; message: string };

export type Result<T> = { ok: true; value: T } | { ok: false; error: CommerceError };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const err = <T = never>(error: CommerceError): Result<T> => ({ ok: false, error });

/**
 * The one sentence the storefront shows for each error kind. Keeping the copy
 * here (and not in each adapter) is what makes both providers read the same.
 */
export function describeError(error: CommerceError): { title: string; detail: string } {
  switch (error.kind) {
    case "stock_conflict":
      return {
        title: "That item just ran low",
        detail:
          error.available && error.available > 0
            ? `Only ${error.available} left, so your cart wasn't changed. Try again with a smaller quantity.`
            : "Someone got there first, so your cart wasn't changed. Try again in a moment.",
      };
    case "provider_unavailable":
      return {
        title: "The store didn't answer",
        detail: "Your cart is safe. Try again in a moment.",
      };
    case "not_found":
      return { title: "We couldn't find that", detail: `This ${error.resource} no longer exists.` };
    case "invalid_input":
      return { title: "That didn't look right", detail: error.message };
    case "contract_violation":
      return {
        title: "The store sent something unexpected",
        detail: "We stopped before showing you wrong prices or stock.",
      };
  }
}
