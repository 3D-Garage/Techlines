import { test, expect } from "@playwright/test";

const item = { id: "507f1f77bcf86cd799439011", name: "Test product", image: "/favicon.png", price: 1000, stock: 12, qty: 1 };
const quote = (subtotal, shippingPrice = 1490) => ({
  subtotal, shippingMethod: "standard", shippingPrice, total: subtotal + shippingPrice, currency: "HUF",
});
const checkout = page => page.getByRole("button", { name: "Pénztár", exact: true });
const retry = page => page.getByRole("button", { name: "Árajánlat újratöltése" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(product => localStorage.setItem("cartItems", JSON.stringify([product])), item);
  await page.route("**/api/**", route => route.fulfill({ json: [] }));
  await page.route(`**/api/products/${item.id}`, route => route.fulfill({ json: { ...item, _id: item.id } }));
});

test("cart blocks checkout on failed or invalid quotes and recovers on retry (#39)", async ({ page }) => {
  const responses = [
    { status: 503, json: {} }, { json: quote(0, 0) }, { json: quote(1000) },
    { status: 409, json: { message: "Insufficient stock" } }, { json: quote(10000, 0) },
  ];
  await page.route("**/api/checkout/quote", route => route.fulfill(responses.shift()));
  await page.goto("/cart");
  for (let i = 0; i < 2; i++) {
    await expect(retry(page)).toBeVisible();
    await expect(checkout(page)).toBeDisabled();
    await expect(page.getByText(/^(0 Ft|Ingyenes)$/)).toHaveCount(0);
    await retry(page).click();
  }
  await expect(checkout(page)).toBeEnabled();
  await expect(page.getByText(/^2\s?490 Ft$/)).toBeVisible();
  await page.getByRole("combobox").selectOption("10");
  await expect(retry(page)).toBeVisible();
  await expect(page.getByText(/^2\s?490 Ft$/)).toHaveCount(0);
  await expect(checkout(page)).toBeDisabled();
  await retry(page).click();
  await expect(page.getByText("Ingyenes", { exact: true })).toBeVisible();
  await expect(checkout(page)).toBeEnabled();
});

test("a delayed quote cannot replace the updated cart total (#39)", async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route("**/api/checkout/quote", async route => {
    const qty = Number(route.request().postDataJSON().items[0].qty);
    if (qty === 1) await pending;
    await route.fulfill({ json: quote(1000 * qty) });
  });
  const request = page.waitForRequest("**/api/checkout/quote");
  await page.goto("/cart", { waitUntil: "domcontentloaded" });
  const first = await request;
  await expect(checkout(page)).toBeDisabled();
  await page.getByRole("combobox").selectOption("2");
  await expect(page.getByText(/^3\s?490 Ft$/)).toBeVisible();
  release();
  await expect.poll(() => first.failure() || first.response()).toBeTruthy();
  await expect(page.getByText(/^3\s?490 Ft$/)).toBeVisible();
  await expect(checkout(page)).toBeEnabled();
});
