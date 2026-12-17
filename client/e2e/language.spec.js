import { expect, test } from "@playwright/test";

test("Hungarian is the default even for an English browser; changes survive navigation and reload", async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, locale: "en-US" });
  try {
    const page = await context.newPage();
    await page.goto("/login");
    const html = page.locator("html");
    const footer = page.getByRole("contentinfo");
    await expect(html).toHaveAttribute("lang", "hu");
    await expect(page.getByRole("link", { name: "Termékek" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Egyedi megrendelés" })).toHaveAttribute("href", "/custom-order");
    await expect(page.getByRole("link", { name: "Bejelentkezés" })).toBeVisible();
    await expect(footer.getByText("Szeretjük a 3D nyomtatást.")).toBeVisible();
    await expect(footer.getByRole("textbox", { name: "E-mail-cím" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Magyar", exact: true })).toHaveAttribute("aria-pressed", "true");

    const english = page.getByRole("button", { name: "English", exact: true });
    await english.focus();
    await english.press("Enter");
    await expect(english).toBeFocused();
    await expect(english).toHaveAttribute("aria-pressed", "true");
    await expect(html).toHaveAttribute("lang", "en");
    await expect(footer.getByText("We love 3D printing.")).toBeVisible();
    await expect(footer.getByRole("button", { name: "Subscribe" })).toBeVisible();
    await page.getByRole("link", { name: "Sign Up", exact: true }).click();
    await expect(page).toHaveURL(/\/registration$/);
    await page.reload();
    await expect(html).toHaveAttribute("lang", "en");
    await expect(page.getByRole("link", { name: "Custom order", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Magyar", exact: true }).click();
    await page.reload();
    await expect(html).toHaveAttribute("lang", "hu");
  } finally {
    await context.close();
  }
});

test("mobile navigation switches languages without overflowing a 320px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/login");
  await page.getByRole("button", { name: "Menü megnyitása" }).click();
  const nav = page.getByRole("navigation", { name: "Fő navigáció" });
  await expect(nav.getByRole("link", { name: "Regisztráció" })).toBeVisible();
  await nav.getByRole("button", { name: "English", exact: true }).click();
  const englishNav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(englishNav.getByRole("link", { name: "Sign Up" })).toBeVisible();
  await expect(englishNav.getByRole("button", { name: "English", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const element of [englishNav, page.getByRole("contentinfo")]) {
    expect(await element.evaluate((node) => {
      const { left, right } = node.getBoundingClientRect();
      return left >= 0 && right <= window.innerWidth && node.scrollWidth <= node.clientWidth;
    })).toBe(true);
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "Open menu" }).click();
  await englishNav.getByRole("button", { name: "Magyar", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page.getByRole("button", { name: "Menü bezárása" })).toHaveAttribute("aria-expanded", "true");
});

test("an invalid stored language falls back to Hungarian and account links follow the switch", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("techlines.language", "unexpected");
    localStorage.setItem("userInfo", JSON.stringify({ _id: "507f1f77bcf86cd799439013", name: "Test Admin", token: "test-token", expiresAt: Date.now() + 900000, isAdmin: true }));
  });
  await page.goto("/cart");
  const account = page.getByRole("button", { name: "Test Admin" });
  await account.click();
  const menu = page.getByRole("menu");
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(menu.getByRole("menuitem", { name: "Rendeléseim" })).toHaveAttribute("href", "/your-orders");
  await expect(menu.getByRole("menuitem", { name: "Adminisztráció" })).toHaveAttribute("href", "/admin-console");
  // Chakra moves focus after the menu opens. Send Escape to the menu itself.
  await menu.press("Escape");
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await account.click();
  await expect(menu.getByRole("menuitem", { name: "Profile" })).toHaveAttribute("href", "/profile");
  await expect(menu.getByRole("menuitem", { name: "Your Orders" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Admin Console" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Logout" })).toBeVisible();
});

test("product badges, active form errors, and the custom quote form follow HU/EN", async ({ page }) => {
  await page.route("**/api/products", (route) => route.fulfill({ json: [{
    _id: "507f1f77bcf86cd799439014", name: "Fixture", image: "/favicon.png",
    productIsNew: true, stock: 0, price: 2000, rating: 0, numberOfReviews: 0,
  }] }));
  await page.route("**/api/custom-orders/config", (route) => route.fulfill({
    json: { maxFileSizeBytes: 10485760, supportedExtensions: [".stl"] },
  }));
  await page.goto("/products");
  await expect(page.getByText("Elfogyott", { exact: true })).toBeVisible();
  await expect(page.getByText("Új", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByText("Sold Out", { exact: true })).toBeVisible();
  await expect(page.getByText("New", { exact: true })).toBeVisible();

  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("An email address is required.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Magyar", exact: true }).click();
  await expect(page.getByText("Add meg az e-mail-címedet.", { exact: true })).toBeVisible();

  await page.goto("/custom-order");
  await page.getByRole("button", { name: "Kérés elküldése", exact: true }).click();
  await expect(page.getByText("Add meg a neved.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Contact details", exact: true })).toBeVisible();
  await expect(page.getByText("Enter your name.", { exact: true })).toBeVisible();
});

test("an unknown API error uses a localized user-facing fallback", async ({ page }) => {
  await page.route("**/api/products", (route) => route.fulfill({
    status: 503, json: { message: "Internal supplier debug message" },
  }));
  await page.goto("/products");
  await expect(page.getByText("A termékek nem tölthetők be.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByText("Could not load products.", { exact: true })).toBeVisible();
  await expect(page.getByText("Internal supplier debug message")).toHaveCount(0);
});

test("known sign-in API errors keep their meaning after switching languages", async ({ page }) => {
  await page.route("**/api/users/login", (route) => route.fulfill({
    status: 401, json: { message: "Invalid email or password" },
  }));
  await page.goto("/login");
  await page.locator('input[name="email"]').fill("fixture@example.com");
  await page.locator('input[name="password"]').fill("fixture");
  await page.getByRole("button", { name: "Bejelentkezés", exact: true }).click();
  await expect(page.getByText("Hibás e-mail-cím vagy jelszó.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("alert").getByText("Invalid credentials", { exact: true })).toBeVisible();
});
