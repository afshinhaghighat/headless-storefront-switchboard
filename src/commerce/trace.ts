/**
 * A trace records one adapter call: what went over the wire and what came out
 * of the translator. The demo's "wire tap" panel renders these side by side.
 */
export interface WireTrace {
  id: number;
  provider: string;
  operation: string;
  request: { method: string; url: string; body?: unknown };
  response: { status: number; body: unknown } | { status: 0; body: string };
  normalized: unknown;
  ok: boolean;
  durationMs: number;
  at: number;
}

type Listener = (trace: WireTrace) => void;

const listeners = new Set<Listener>();
let counter = 0;

export function emitTrace(trace: Omit<WireTrace, "id" | "at">): void {
  const full: WireTrace = { ...trace, id: ++counter, at: Date.now() };
  for (const listener of listeners) listener(full);
}

export function onTrace(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
