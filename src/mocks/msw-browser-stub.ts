/** Server-side stand-in for `msw/browser`, which only exists in browsers. */
export function setupWorker(): never {
  throw new Error("msw/browser is only available in the browser");
}
