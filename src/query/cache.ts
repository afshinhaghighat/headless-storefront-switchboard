"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { CommerceError, Result } from "../commerce";

/**
 * A deliberately small query cache: keyed entries, request de-duplication,
 * subscriptions and invalidation. It is the "query layer" between routes and
 * adapters, and it only ever stores provider-neutral `Result` values.
 */
export type QueryState<T> =
  | { status: "idle" | "loading"; data?: T; error?: undefined }
  | { status: "success"; data: T; error?: undefined }
  | { status: "error"; data?: T; error: CommerceError };

interface Entry {
  state: QueryState<unknown>;
  promise?: Promise<void>;
  fetcher?: () => Promise<Result<unknown>>;
}

const entries = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const IDLE: QueryState<never> = { status: "idle" };

function notify(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

function entry(key: string): Entry {
  let found = entries.get(key);
  if (!found) {
    found = { state: IDLE };
    entries.set(key, found);
  }
  return found;
}

export function setQueryData<T>(key: string, data: T): void {
  entry(key).state = { status: "success", data };
  notify(key);
}

export function getQueryState<T>(key: string): QueryState<T> {
  return (entries.get(key)?.state ?? IDLE) as QueryState<T>;
}

export function fetchQuery<T>(key: string, fetcher: () => Promise<Result<T>>, { force = false } = {}): Promise<void> {
  const current = entry(key);
  current.fetcher = fetcher as () => Promise<Result<unknown>>;
  if (current.promise) return current.promise;
  if (!force && current.state.status === "success") return Promise.resolve();
  current.state = { status: "loading", data: current.state.data };
  notify(key);
  current.promise = fetcher()
    .then((result) => {
      current.state = result.ok
        ? { status: "success", data: result.value }
        : { status: "error", data: current.state.data, error: result.error };
    })
    .finally(() => {
      current.promise = undefined;
      notify(key);
    });
  return current.promise;
}

/** Re-fetch every cached query whose key starts with `prefix`. */
export function invalidate(prefix: string): void {
  for (const [key, value] of entries) {
    if (key.startsWith(prefix) && value.fetcher) {
      void fetchQuery(key, value.fetcher, { force: true });
    }
  }
}

export function clearQueries(): void {
  entries.clear();
}

function subscribe(key: string, listener: () => void) {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  return () => set!.delete(listener);
}

export function useQuery<T>(key: string | null, fetcher: () => Promise<Result<T>>): QueryState<T> & { refetch: () => void } {
  const state = useSyncExternalStore(
    useCallback((listener) => (key ? subscribe(key, listener) : () => {}), [key]),
    () => (key ? getQueryState<T>(key) : (IDLE as QueryState<T>)),
    () => IDLE as QueryState<T>,
  );
  useEffect(() => {
    if (key) void fetchQuery(key, fetcher);
    // The fetcher is identified by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const refetch = useCallback(() => {
    if (key) void fetchQuery(key, fetcher, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { ...state, refetch };
}
