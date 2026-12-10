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
    localStorage.setItem("userInfo", JSON.stringify({ _id: "507f1f77bcf86cd799439013", name: "Test Admin", token: "test-token", isAdmin: true }));
  });
  await page.goto("/cart");
  const account = page.getByRole("button", { name: "Test Admin" });
  await account.click();
  const menu = page.getByRole("menu");
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(menu.getByRole("menuitem", { name: "Rendeléseim" })).toHaveAttribute("href", "/your-orders");
  await expect(menu.getByRole("menuitem", { name: "Adminisztráció" })).toHaveAttribute("href", "/admin-console");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await account.click();
  await expect(menu.getByRole("menuitem", { name: "Profile" })).toHaveAttribute("href", "/profile");
  await expect(menu.getByRole("menuitem", { name: "Your Orders" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Admin Console" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Logout" })).toBeVisible();
});
