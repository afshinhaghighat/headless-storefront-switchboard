"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Cart, CommerceError, Product, ProductSummary, Result } from "../commerce";
import { fetchQuery, getQueryState, invalidate, setQueryData, useQuery } from "./cache";
import { useCommerce } from "./provider-context";

/** Query keys always start with the provider id, so switching never mixes data. */
export const keys = {
  products: (provider: string) => `${provider}:products`,
  product: (provider: string, handle: string) => `${provider}:product:${handle}`,
  cart: (provider: string) => `${provider}:cart`,
};

export function useProducts() {
  const { provider, providerId } = useCommerce();
  return useQuery<ProductSummary[]>(keys.products(providerId), () => provider.listProducts());
}

export function useProduct(handle: string) {
  const { provider, providerId } = useCommerce();
  return useQuery<Product>(keys.product(providerId, handle), () => provider.getProduct(handle));
}

const cartIdKey = (provider: string) => `switchboard:cart:${provider}`;

function readCartId(provider: string): string | null {
  try {
    return localStorage.getItem(cartIdKey(provider));
  } catch {
    return null;
  }
}

function writeCartId(provider: string, id: string | null) {
  try {
    if (id) localStorage.setItem(cartIdKey(provider), id);
    else localStorage.removeItem(cartIdKey(provider));
  } catch {
    /* storage blocked */
  }
}

export type CartAction =
  | { type: "add"; variantId: string; quantity: number; label: string }
  | { type: "update"; lineId: string; quantity: number; label: string }
  | { type: "remove"; lineId: string; label: string };

export interface CartFailure {
  error: CommerceError;
  action: CartAction;
}

/**
 * The cart for the active provider. Each backend keeps its own cart id, and
 * every mutation reports a typed failure the UI can render and retry.
 */
export function useCart() {
  const { provider, providerId } = useCommerce();
  const key = keys.cart(providerId);
  const [pending, setPending] = useState<CartAction | null>(null);
  const [failure, setFailure] = useState<CartFailure | null>(null);
  const [lastSuccess, setLastSuccess] = useState<CartAction | null>(null);
  const providerRef = useRef(provider);
  providerRef.current = provider;

  const load = useCallback(async (): Promise<Result<Cart>> => {
    const id = readCartId(providerId);
    if (id) {
      const existing = await provider.getCart(id);
      if (existing.ok || existing.error.kind !== "not_found") return existing;
    }
    const created = await provider.createCart();
    if (created.ok) writeCartId(providerId, created.value.id);
    return created;
  }, [provider, providerId]);

  const query = useQuery<Cart>(key, load);

  useEffect(() => {
    setFailure(null);
    setPending(null);
    setLastSuccess(null);
  }, [providerId]);

  const run = useCallback(
    async (action: CartAction): Promise<boolean> => {
      setPending(action);
      setFailure(null);
      let cart = getQueryState<Cart>(key).data;
      if (!cart) {
        await fetchQuery(key, load);
        cart = getQueryState<Cart>(key).data;
      }
      if (!cart) {
        setPending(null);
        const state = getQueryState<Cart>(key);
        setFailure({
          action,
          error: state.status === "error" ? state.error : { kind: "provider_unavailable", retryable: true, status: null, message: "No cart" },
        });
        return false;
      }
      const p = providerRef.current;
      const result =
        action.type === "add"
          ? await p.addLine(cart.id, { variantId: action.variantId, quantity: action.quantity })
          : action.type === "update"
            ? await p.updateLine(cart.id, action.lineId, action.quantity)
            : await p.removeLine(cart.id, action.lineId);
      setPending(null);
      if (result.ok) {
        setQueryData(key, result.value);
        setLastSuccess(action);
        return true;
      }
      setFailure({ error: result.error, action });
      if (result.error.kind === "stock_conflict") {
        // Stock just changed: refresh what the product page shows.
        invalidate(`${providerId}:product:`);
      }
      return false;
    },
    [key, load, providerId],
  );

  const retry = useCallback(() => (failure ? run(failure.action) : Promise.resolve(false)), [failure, run]);
  const dismiss = useCallback(() => setFailure(null), []);

  return { ...query, pending, failure, lastSuccess, run, retry, dismiss };
}
