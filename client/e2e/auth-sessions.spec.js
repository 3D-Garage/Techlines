import { expect, test } from "@playwright/test";

const account = { _id: "507f1f77bcf86cd799439013", name: "Test buyer", email: "fixture@example.com", token: "access" };

test("legacy login is discarded and administrator MFA is required before login succeeds", async ({ page }) => {
  await page.addInitScript(user => localStorage.setItem("userInfo", JSON.stringify(user)), account);
  await page.route("**/api/products", route => route.fulfill({ json: [] }));
  await page.route("**/api/users/login", route => {
    const { code } = route.request().postDataJSON();
    return code === "012345"
      ? route.fulfill({ json: { ...account, isAdmin: true, expiresAt: Date.now() + 900000 } })
      : route.fulfill({ status: 401, json: { message: "mfaRequired" } });
  });
  await page.goto("/login");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("userInfo"))).toBeNull();
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill("fixture-password");
  const signIn = page.getByRole("button", { name: "Bejelentkezés", exact: true });
  await signIn.click();
  await expect(page.getByText("Add meg a hitelesítő alkalmazás hatjegyű kódját.")).toBeVisible();
  await page.locator('input[name="code"]').fill("012345");
  await signIn.click();
  await expect(page.getByRole("button", { name: account.name })).toBeVisible();
});

test("renewal and remote logout propagate between tabs", async ({ context, page }) => {
  await page.goto("/login");
  await page.evaluate(user => localStorage.setItem("userInfo", JSON.stringify({
    ...user, expiresAt: Date.now() + 60000,
  })), account);
  let renewals = 0;
  await context.route("**/api/users/refresh", route => {
    renewals++;
    return route.fulfill({ json: { ...account, token: "renewed", expiresAt: Date.now() + 900000 } });
  });
  let revoked = false;
  await context.route("**/api/users/logout-all", route => {
    revoked = route.request().headers().authorization === "Bearer renewed";
    return route.fulfill({ status: 204 });
  });
  await page.goto("/profile");
  const second = await context.newPage();
  await second.goto("/profile");
  await Promise.all([page.keyboard.press("Tab"), second.keyboard.press("Tab")]);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("userInfo")).token)).toBe("renewed");
  expect(renewals).toBe(1);
  page.on("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Kijelentkezés minden eszközről" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(second).toHaveURL(/\/login/);
  expect(revoked).toBe(true);
});

test("rejected renewal clears browser state and returns a protected page to login", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(user => localStorage.setItem("userInfo", JSON.stringify({
    ...user, expiresAt: Date.now() + 60000,
  })), account);
  await page.route("**/api/users/refresh", route => route.fulfill({ status: 401, json: { message: "Invalid session." } }));
  await page.goto("/profile");
  await page.keyboard.press("Tab");
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem("userInfo"))).toBeNull();
});
