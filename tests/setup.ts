import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { setupServer } from "msw/node";
import { handlers } from "../src/fixtures/handlers";
import { resetFaults } from "../src/fixtures/faults";
import { resetStore } from "../src/fixtures/store";

export const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
beforeEach(() => {
  resetStore();
  resetFaults();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
