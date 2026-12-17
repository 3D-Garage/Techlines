import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePayPalConfig } from "../config/paypal.js";

const sandbox = {
  APP_ENV: "staging", NODE_ENV: "production", PAYPAL_MODE: "sandbox",
  PAYPAL_CLIENT_ID: "client", PAYPAL_CLIENT_SECRET: "secret", PAYPAL_MERCHANT_ID: "merchant",
  PAYPAL_BASE_URL: "https://api-m.sandbox.paypal.com",
};
const live = { ...sandbox, APP_ENV: "production", PAYPAL_MODE: "live", PAYPAL_BASE_URL: "https://api-m.paypal.com" };

test("production requires explicit live mode and endpoint, staging accepts only Sandbox", () => {
  for (const env of [sandbox, live, { ...live, APP_ENV: undefined }]) {
    assert.doesNotThrow(() => validatePayPalConfig(env));
  }
  for (const env of [
    { ...live, PAYPAL_MODE: undefined }, { ...live, PAYPAL_BASE_URL: undefined },
    { ...live, PAYPAL_BASE_URL: sandbox.PAYPAL_BASE_URL }, { ...live, APP_ENV: "staging" },
    { ...live, NODE_ENV: "staging" }, { ...sandbox, PAYPAL_MODE: "live" },
    { ...sandbox, PAYPAL_BASE_URL: live.PAYPAL_BASE_URL }, { ...sandbox, APP_ENV: "typo" },
    { ...live, PAYPAL_BASE_URL: live.PAYPAL_BASE_URL + ".invalid" },
    { ...live, PAYPAL_CLIENT_SECRET: "test-secret" },
  ]) assert.throws(() => validatePayPalConfig(env));
});

test("empty, whitespace and template credentials fail without exposing values", () => {
  for (const key of ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_MERCHANT_ID"]) {
    for (const value of [undefined, "", " ", "replace-me"]) {
      assert.throws(() => validatePayPalConfig({ ...live, [key]: value }), { message: "PayPal configuration is incomplete" });
    }
  }
});
