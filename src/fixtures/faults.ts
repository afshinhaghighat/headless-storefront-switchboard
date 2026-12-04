/**
 * Fixture flags. Each backend has its own set so the demo (and the tests)
 * can break one provider while the other keeps working.
 */
export interface FaultFlags {
  /** The next add-to-cart or quantity change fails with the provider's stock error. */
  stockConflictOnce: boolean;
  /** The next request fails with an HTTP 503. */
  outageOnce: boolean;
  /** The next product response is missing required fields (exercises Zod). */
  malformedOnce: boolean;
  /** Artificial latency on every response, in milliseconds. */
  latencyMs: number;
}

export type FaultName = keyof FaultFlags;

export const defaultFaults = (): FaultFlags => ({
  stockConflictOnce: false,
  outageOnce: false,
  malformedOnce: false,
  latencyMs: 0,
});

const faults: Record<string, FaultFlags> = {};
type Listener = () => void;
const listeners = new Set<Listener>();

export function getFaults(provider: string): FaultFlags {
  return (faults[provider] ??= defaultFaults());
}

export function setFaults(provider: string, patch: Partial<FaultFlags>): void {
  faults[provider] = { ...getFaults(provider), ...patch };
  listeners.forEach((listener) => listener());
}

export function resetFaults(provider?: string): void {
  for (const key of provider ? [provider] : Object.keys(faults)) {
    faults[key] = defaultFaults();
  }
  listeners.forEach((listener) => listener());
}

/** Reads a one-shot flag and clears it, so a retry succeeds. */
export function consumeFault(provider: string, name: "stockConflictOnce" | "outageOnce" | "malformedOnce"): boolean {
  const current = getFaults(provider);
  if (!current[name]) return false;
  setFaults(provider, { [name]: false });
  return true;
}

export function onFaultsChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Parses `?faults=parcel:stock,ledger:outage,latency=400` style query values,
 * so a Playwright test or a shared link can start with faults switched on.
 */
export function applyFaultQuery(query: string | null | undefined, providers: string[]): void {
  if (!query) return;
  for (const raw of query.split(",")) {
    const token = raw.trim();
    if (!token) continue;
    const [scope, flag] = token.includes(":") ? token.split(":") : ["*", token];
    const targets = scope === "*" ? providers : [scope];
    for (const target of targets) {
      if (flag === "stock") setFaults(target, { stockConflictOnce: true });
      else if (flag === "outage") setFaults(target, { outageOnce: true });
      else if (flag === "malformed") setFaults(target, { malformedOnce: true });
      else if (flag.startsWith("latency=")) setFaults(target, { latencyMs: Number(flag.slice(8)) || 0 });
    }
  }
}
