"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getProvider, isProviderId, providers, type ProviderInfo } from "../adapters/registry";
import type { CommerceProvider, ProviderId } from "../commerce";

const STORAGE_KEY = "switchboard:provider";

interface ProviderContextValue {
  providerId: ProviderId;
  info: ProviderInfo;
  provider: CommerceProvider;
  setProviderId: (id: ProviderId) => void;
}

const Context = createContext<ProviderContextValue | null>(null);

function readInitial(): ProviderId {
  if (typeof window === "undefined") return "ledger";
  const fromUrl = new URLSearchParams(window.location.search).get("provider");
  if (isProviderId(fromUrl)) return fromUrl;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isProviderId(stored)) return stored;
  } catch {
    /* storage blocked */
  }
  return "ledger";
}

/**
 * Holds the active backend. The choice comes from `?provider=` first, then
 * localStorage, and is written back to both so links and reloads keep it.
 */
export function CommerceProviderSwitch({ children }: { children: ReactNode }) {
  const [providerId, setId] = useState<ProviderId>("ledger");

  useEffect(() => {
    setId(readInitial());
  }, []);

  const setProviderId = useCallback((id: ProviderId) => {
    setId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage blocked */
    }
    const url = new URL(window.location.href);
    url.searchParams.set("provider", id);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const value = useMemo<ProviderContextValue>(
    () => ({
      providerId,
      info: providers.find((provider) => provider.id === providerId)!,
      provider: getProvider(providerId),
      setProviderId,
    }),
    [providerId, setProviderId],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCommerce(): ProviderContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useCommerce must be used inside <CommerceProviderSwitch>");
  return value;
}
