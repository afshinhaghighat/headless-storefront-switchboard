import type { CommerceProvider, ProviderId } from "../commerce";
import { createLedgerAdapter } from "./ledger/adapter";
import { createParcelAdapter } from "./parcel/adapter";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  style: string;
  /** Accent used by the demo's switchboard. */
  accent: string;
  create: () => CommerceProvider;
}

/** Every adapter the storefront can switch between. Add a third one here. */
export const providers: ProviderInfo[] = [
  { id: "ledger", label: "Ledger", style: "GraphQL · decimal strings · userErrors", accent: "ledger", create: () => createLedgerAdapter() },
  { id: "parcel", label: "Parcel", style: "REST · integer cents · HTTP 409s", accent: "parcel", create: () => createParcelAdapter() },
];

export const providerIds = providers.map((provider) => provider.id);

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && providerIds.includes(value as ProviderId);
}

const instances = new Map<string, CommerceProvider>();

export function getProvider(id: ProviderId): CommerceProvider {
  let instance = instances.get(id);
  if (!instance) {
    const info = providers.find((provider) => provider.id === id);
    if (!info) throw new Error(`Unknown provider ${id}`);
    instance = info.create();
    instances.set(id, instance);
  }
  return instance;
}

export { createLedgerAdapter, createParcelAdapter };
