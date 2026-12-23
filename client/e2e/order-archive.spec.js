import { test, expect } from "@playwright/test";

test("admin can archive after delivery and restore both completed and legacy orders (#44)", async ({ page }) => {
  const date = "2026-10-05T12:00:00Z";
  const paid = {
    _id: "paid", username: "Test buyer", createdAt: date, totalPrice: 2490,
    checkoutId: "checkout", paymentStatus: "COMPLETED", paidAt: date, isDelivered: false,
    orderItems: [{ _id: "one", name: "Bracket", qty: 1 }],
  };
  const legacy = { ...paid, _id: "legacy", username: "Legacy buyer", archivedAt: date };
  const orders = [paid, legacy];
  const actions = [];
  await page.addInitScript(() => localStorage.setItem("userInfo", JSON.stringify({
    _id: "admin", name: "Test Admin", token: "admin-token", expiresAt: Date.now() + 900000, isAdmin: true,
  })));
  page.on("dialog", dialog => dialog.accept());
  await page.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/orders")) return route.fulfill({ json: [] });
    expect(request.headers().authorization).toBe("Bearer admin-token");
    if (request.method() === "GET") {
      const archived = url.searchParams.get("archived") === "true";
      return route.fulfill({ json: orders.filter(order => Boolean(order.archivedAt) === archived) });
    }
    const order = orders.find(item => url.pathname.split("/")[3] === item._id);
    actions.push(request.method() + " " + url.pathname);
    if (request.method() === "PUT") Object.assign(order, { isDelivered: true, deliveredAt: date });
    if (request.method() === "DELETE") order.archivedAt = date;
    if (request.method() === "POST") delete order.archivedAt;
    await route.fulfill({ json: order });
  });
  await page.goto("/admin-console");
  await page.getByRole("tab", { name: "Rendelések", exact: true }).click();
  const buyer = page.getByRole("row").filter({ hasText: "Test buyer" });
  const old = page.getByRole("row").filter({ hasText: "Legacy buyer" });
  const archive = buyer.getByRole("button", { name: "Archiválás" });
  const toggle = page.getByText("Archivált rendelések", { exact: true });
  await expect(archive).toBeDisabled();
  await buyer.getByRole("button", { name: "Kézbesítve" }).click();
  await expect(archive).toBeEnabled();
  await archive.click();
  await expect(buyer).toHaveCount(0);
  await toggle.click();
  await expect(old.getByText(/Archiválva:/)).toBeVisible();
  await expect(old.getByRole("button", { name: "Kézbesítve" })).toHaveCount(0);
  await buyer.getByRole("button", { name: "Visszaállítás" }).click();
  await expect(buyer).toHaveCount(0);
  await old.getByRole("button", { name: "Visszaállítás" }).click();
  await expect(page.getByText("Nincs archivált rendelés.")).toBeVisible();
  await toggle.click();
  await expect(archive).toBeEnabled();
  await expect(old.getByRole("button", { name: "Archiválás" })).toBeDisabled();
  await expect(old.getByRole("button", { name: "Kézbesítve" })).toBeEnabled();
  expect(actions).toEqual([
    "PUT /api/orders/paid", "DELETE /api/orders/paid",
    "POST /api/orders/paid/restore", "POST /api/orders/legacy/restore",
  ]);
});

test("customers still see archived purchases in their own history", async ({ page }) => {
  const id = "507f1f77bcf86cd799439013";
  await page.addInitScript(userId => {
    localStorage.setItem("userInfo", JSON.stringify({ _id: userId, token: "customer-token", expiresAt: Date.now() + 900000, name: "Buyer" }));
    localStorage.setItem("techlines.language", "en");
  }, id);
  await page.route(`**/api/users/${id}`, route => route.fulfill({ json: [{
    _id: "archived-purchase", createdAt: "2026-10-05T12:00:00Z", archivedAt: "2026-10-12T12:00:00Z",
    orderItems: [{ _id: "item", qty: 1, name: "Bracket" }], totalPrice: 2490, isDelivered: true,
  }] }));
  await page.goto("/your-orders");
  const row = page.getByRole("row").filter({ hasText: "archived-purchase" });
  await expect(row.getByText("1 × Bracket")).toBeVisible();
  await expect(row.getByRole("button", { name: /restore|archive/i })).toHaveCount(0);
});

test("admin retries a failed email without repeating payment or altering delivery", async ({ page }) => {
  const order = {
    _id: "paid", username: "Buyer", createdAt: "2026-10-05T12:00:00Z", totalPrice: 2490,
    orderItems: [{ _id: "one", name: "Bracket", qty: 1 }],
    paymentStatus: "COMPLETED", isDelivered: false, confirmation: { state: "failed", attempts: 5 },
  };
  const writes = [];
  await page.addInitScript(() => localStorage.setItem("userInfo", JSON.stringify({
    _id: "admin", name: "Test Admin", token: "admin-token", isAdmin: true, expiresAt: Date.now() + 900000,
  })));
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") {
      writes.push(request.method() + " " + path);
      order.confirmation = { state: "queued", attempts: 0 };
      return route.fulfill({ status: 202, json: order.confirmation });
    }
    return route.fulfill({ json: path === "/api/orders" ? [order] : [] });
  });
  await page.goto("/admin-console");
  await page.getByRole("tab", { name: "Rendelések", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "Buyer" });
  await expect(row.getByText("Sikertelen küldés")).toBeVisible();
  await row.getByRole("button", { name: "Újrapróbálás" }).click();
  await expect(row.getByText("Küldésre vár")).toBeVisible();
  await expect(row.getByRole("button", { name: "Újrapróbálás" })).toHaveCount(0);
  expect(writes).toEqual(["POST /api/orders/paid/confirmation/retry"]);
});
