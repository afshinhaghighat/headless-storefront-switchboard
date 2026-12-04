import { expect, test, type Page } from "@playwright/test";

/**
 * The acceptance flow, run once per backend: the test never mentions a
 * provider-specific field, only what a shopper sees.
 */
const providers = ["ledger", "parcel"] as const;

async function openWith(page: Page, path: string, provider: string, faults?: string) {
  const query = new URLSearchParams({ provider });
  if (faults) query.set("faults", faults);
  await page.goto(`${path}?${query}`);
}

async function cartErrorText(page: Page) {
  const notice = page.getByTestId("cart-error");
  await expect(notice).toBeVisible();
  return {
    kind: await notice.getAttribute("data-kind"),
    title: await page.getByTestId("cart-error-title").textContent(),
    detail: await page.getByTestId("cart-error-detail").textContent(),
    retry: await page.getByTestId("retry").isVisible(),
  };
}

for (const provider of providers) {
  test.describe(`storefront on ${provider}`, () => {
    test("browse, pick a variant, add to cart and update quantity", async ({ page }) => {
      await openWith(page, "/", provider);
      await expect(page.locator(".site-header").getByTestId(`provider-${provider}`)).toHaveAttribute("aria-checked", "true");
      await expect(page.getByTestId("catalog").locator("a")).toHaveCount(6);

      await page.getByTestId("product-card-merino-watch-cap").click();
      await expect(page.getByTestId("product-title")).toHaveText("Merino Watch Cap");

      // Rust is made in size M only: choosing it jumps to M, and S becomes "not offered".
      await page.getByTestId("option-Color-Rust").click();
      await expect(page.getByTestId("option-Size-M")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("option-Size-S")).toHaveClass(/state-not_offered/);
      await expect(page.getByTestId("price")).toContainText("$36.00");

      // Navy L is sold out: selectable, but not purchasable.
      await page.getByTestId("option-Color-Navy").click();
      await page.getByTestId("option-Size-L").click();
      await expect(page.getByTestId("stock")).toHaveText("Sold out");
      await expect(page.getByTestId("add-to-cart")).toBeDisabled();

      // Navy M is low stock.
      await page.getByTestId("option-Size-M").click();
      await expect(page.getByTestId("stock")).toHaveText("Only 4 left");
      await page.getByRole("button", { name: "Increase quantity" }).click();
      await page.getByTestId("add-to-cart").click();
      await expect(page.getByTestId("added")).toBeVisible();
      await expect(page.getByTestId("cart-count")).toHaveText("2");

      await page.getByTestId("cart-link").click();
      await expect(page.getByTestId("cart-line")).toHaveCount(1);
      await expect(page.getByTestId("line-total")).toHaveText("$64.00");

      await page.getByTestId("line-increase").click();
      await expect(page.getByTestId("line-qty")).toHaveText("3");
      await expect(page.getByTestId("cart-subtotal")).toHaveText("$96.00");

      await page.getByTestId("line-decrease").click();
      await expect(page.getByTestId("line-qty")).toHaveText("2");
      await page.getByTestId("line-remove").click();
      await expect(page.getByTestId("cart-empty")).toBeVisible();
    });

    test("sale prices and backorders render the same", async ({ page }) => {
      await openWith(page, "/products/enamel-camp-mug/", provider);
      await page.getByTestId("option-Color-Ember").click();
      await expect(page.getByTestId("price")).toContainText("$19.00");
      await expect(page.getByTestId("price")).toContainText("$24.00");

      await openWith(page, "/products/waxed-canvas-tote/", provider);
      await page.getByTestId("option-Color-Sand").click();
      await expect(page.getByTestId("stock")).toHaveText("Backorder · ships in 14 days");
      await expect(page.getByTestId("add-to-cart")).toHaveText("Pre-order");
    });

    test("a provider-specific stock error shows the retryable cart message", async ({ page }) => {
      await openWith(page, "/products/enamel-camp-mug/", provider, `${provider}:stock`);
      await page.getByTestId("add-to-cart").click();
      const error = await cartErrorText(page);
      expect(error).toEqual({
        kind: "stock_conflict",
        title: "That item just ran low",
        detail: "Someone got there first, so your cart wasn't changed. Try again in a moment.",
        retry: true,
      });
      await page.getByTestId("retry").click();
      await expect(page.getByTestId("added")).toBeVisible();
      await expect(page.getByTestId("cart-count")).toHaveText("1");
    });

    test("a real shortage says how many are left", async ({ page }) => {
      await openWith(page, "/products/enamel-camp-mug/", provider);
      await page.getByTestId("option-Color-Chalk").click();
      for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Increase quantity" }).click();
      await page.getByTestId("add-to-cart").click();
      const error = await cartErrorText(page);
      expect(error.detail).toBe("Only 3 left, so your cart wasn't changed. Try again with a smaller quantity.");
    });

    test("an outage is retryable", async ({ page }) => {
      // The cart page makes exactly one request on load, so the outage hits it.
      await openWith(page, "/cart/", provider, `${provider}:outage`);
      await expect(page.getByTestId("cart-error-title")).toHaveText("The store didn't answer");
      await page.getByTestId("retry").click();
      await expect(page.getByTestId("cart-empty")).toBeVisible();
    });

    test("malformed provider data is refused, not rendered", async ({ page }) => {
      await openWith(page, "/products/enamel-camp-mug/", provider, `${provider}:malformed`);
      await expect(page.getByTestId("cart-error")).toHaveAttribute("data-kind", "contract_violation");
      await expect(page.getByTestId("retry")).toHaveCount(0);
    });
  });
}

test("both providers show an identical stock-conflict message", async ({ browser }) => {
  const messages = [];
  for (const provider of providers) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await openWith(page, "/products/enamel-camp-mug/", provider, `${provider}:stock`);
    await page.getByTestId("add-to-cart").click();
    messages.push(await cartErrorText(page));
    await context.close();
  }
  expect(messages[0]).toEqual(messages[1]);
});

test("switching providers keeps the page and swaps the backend", async ({ page }) => {
  await openWith(page, "/products/waxed-canvas-tote/", "ledger");
  await expect(page.getByTestId("product-view")).toHaveAttribute("data-provider", "ledger");
  await page.locator(".site-header").getByTestId("provider-parcel").click();
  await expect(page.getByTestId("product-view")).toHaveAttribute("data-provider", "parcel");
  await expect(page).toHaveURL(/provider=parcel/);
  await expect(page.getByTestId("product-title")).toHaveText("Waxed Canvas Tote");
});

test("the how-it-works lab shows identical normalized output", async ({ page }) => {
  await page.goto("/how-it-works/");
  await expect(page.getByTestId("lab-match")).toHaveText("identical from both");
  await page.getByTestId("duel-run").click();
  await expect(page.getByTestId("duel-ledger").getByTestId("duel-title")).toHaveText("That item just ran low");
  await expect(page.getByTestId("duel-parcel").getByTestId("duel-detail")).toHaveText(
    await page.getByTestId("duel-ledger").getByTestId("duel-detail").textContent() ?? "",
  );
});
