"use client";

let started: Promise<unknown> | null = null;

/**
 * Starts the MSW service worker that serves both fixture backends in the
 * browser. Safe to call more than once. Imported lazily so the server build
 * never touches `msw/browser`.
 */
export function startFixtureBackends(): Promise<unknown> {
  if (!started) {
    started = (async () => {
      const [{ setupWorker }, { handlers }] = await Promise.all([import("msw/browser"), import("../fixtures/handlers")]);
      const worker = setupWorker(...handlers);
      const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      return worker.start({
        serviceWorker: { url: `${base}/mockServiceWorker.js` },
        onUnhandledFrame: "bypass",
        quiet: true,
      });
    })();
  }
  return started;
}
