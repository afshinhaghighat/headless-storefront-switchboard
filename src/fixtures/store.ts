import { findSeedVariant, type SeedVariant } from "./seed";

/**
 * A tiny in-memory cart database shared by both fixture backends, plus live
 * inventory. In the browser it is mirrored to sessionStorage so a reload keeps
 * your cart. Each provider owns separate carts, like two real backends would.
 */
export interface StoredLine {
  lineId: string;
  sku: string;
  quantity: number;
}

export interface StoredCart {
  id: string;
  provider: string;
  lines: StoredLine[];
}

interface State {
  carts: Record<string, StoredCart>;
  seq: number;
}

const STORAGE_KEY = "switchboard:fixture-db:v1";

function hasSessionStorage(): boolean {
  try {
    return typeof sessionStorage !== "undefined";
  } catch {
    return false;
  }
}

function load(): State {
  if (hasSessionStorage()) {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as State;
    } catch {
      /* ignore corrupt or blocked storage */
    }
  }
  return { carts: {}, seq: 1 };
}

let state: State = load();

function persist(): void {
  if (!hasSessionStorage()) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: the demo still works in memory */
  }
}

export function resetStore(): void {
  state = { carts: {}, seq: 1 };
  persist();
}

function nextId(prefix: string): string {
  const id = `${prefix}${String(state.seq++).padStart(4, "0")}`;
  return id;
}

export function createStoredCart(provider: string, idPrefix: string): StoredCart {
  const cart: StoredCart = { id: nextId(idPrefix), provider, lines: [] };
  state.carts[cart.id] = cart;
  persist();
  return cart;
}

export function getStoredCart(id: string): StoredCart | undefined {
  return state.carts[id];
}

export type StockCheck = { ok: true } | { ok: false; available: number };

/** Can `quantity` units of this variant be in one cart? */
export function checkStock(variant: SeedVariant, quantity: number): StockCheck {
  if (variant.policy === "continue") return { ok: true };
  if (quantity <= variant.inventory) return { ok: true };
  return { ok: false, available: Math.max(variant.inventory, 0) };
}

export function addStoredLine(
  cart: StoredCart,
  sku: string,
  quantity: number,
  linePrefix: string,
): StockCheck {
  const found = findSeedVariant(sku);
  if (!found) throw new Error(`Unknown SKU ${sku}`);
  const existing = cart.lines.find((line) => line.sku === sku);
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  const check = checkStock(found.variant, nextQuantity);
  if (!check.ok) return check;
  if (existing) existing.quantity = nextQuantity;
  else cart.lines.push({ lineId: nextId(linePrefix), sku, quantity });
  persist();
  return check;
}

export function updateStoredLine(cart: StoredCart, lineId: string, quantity: number): StockCheck | "missing" {
  const line = cart.lines.find((candidate) => candidate.lineId === lineId);
  if (!line) return "missing";
  if (quantity <= 0) {
    cart.lines = cart.lines.filter((candidate) => candidate.lineId !== lineId);
    persist();
    return { ok: true };
  }
  const found = findSeedVariant(line.sku);
  if (!found) return "missing";
  const check = checkStock(found.variant, quantity);
  if (!check.ok) return check;
  line.quantity = quantity;
  persist();
  return check;
}
