"use client";

import { useEffect, useState, type ReactNode } from "react";
import { providerIds } from "../adapters/registry";
import { applyFaultQuery } from "../fixtures/faults";
import { startFixtureBackends } from "../mocks/browser";

/**
 * Starts both fixture backends (MSW in a service worker) before anything
 * fetches. `?faults=parcel:stock` style flags are applied on boot.
 */
export function MockGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    startFixtureBackends()
      .then(() => {
        applyFaultQuery(new URLSearchParams(window.location.search).get("faults"), providerIds);
        if (alive) setReady(true);
      })
      .catch((error: unknown) => {
        if (alive) setFailed(error instanceof Error ? error.message : String(error));
      });
    return () => {
      alive = false;
    };
  }, []);

  if (failed) {
    return (
      <div className="boot">
        <p className="boot-title">The fixture backends couldn't start.</p>
        <p className="muted">This demo needs service workers. Try a regular (non-private) browser window. ({failed})</p>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="boot" aria-live="polite">
        <span className="boot-spinner" aria-hidden />
        <p className="boot-title">Connecting the lines…</p>
      </div>
    );
  }
  return <>{children}</>;
}
