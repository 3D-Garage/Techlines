import test from "node:test";
import assert from "node:assert/strict";
import { receiptSettings, confirmationJob, confirmationMessage } from "../services/orderConfirmation.js";

const env = {
  NODE_ENV: "production", APP_ENV: "production", PAYPAL_MODE: "live", ORDER_EMAIL_MODE: "live",
  ORDER_TERMS_URL: "https://shop.example.com/terms/2026", ORDER_TERMS_VERSION: "2026",
  ORDER_SUPPORT_EMAIL: "help@example.com", SMTP_FROM: "sender@example.com",
};
const order = {
  _id: "507f1f77bcf86cd799439013", email: "customer@example.com", paypalCaptureId: "private-payment-id",
  confirmation: confirmationJob(receiptSettings("hu", env)),
  shippingMethod: "foxpost", foxpostLocker: { name: "BOX", address: "Street 1" },
  shippingPrice: 1490, totalPrice: 3490,
  orderItems: [{ name: "Bracket\r\nitem", qty: 2, price: 1000 }],
};

test("live mail uses the order snapshot, a stable Message-ID and no payment secrets", () => {
  const message = confirmationMessage(order, env);
  assert.equal(message.to, order.email);
  assert.equal(message.replyTo, env.ORDER_SUPPORT_EMAIL);
  assert.equal(message.messageId, confirmationMessage(order, env).messageId);
  assert.equal(message.html, undefined);
  assert.equal(message.attachments, undefined);
  for (const value of [order._id, "2 ×", "1490 Ft", "3490 Ft", "FOXPOST", "Street 1", "BOX", env.ORDER_TERMS_URL, env.ORDER_SUPPORT_EMAIL]) {
    assert.ok(message.text.replace(/(\d)\s(?=\d)/g, "$1").includes(value));
  }
  assert.ok(!message.text.includes(order.paypalCaptureId));
  assert.ok(!message.text.includes("\r"));
});

test("sandbox, disabled and invalid configuration cannot send to a live customer", () => {
  assert.equal(confirmationJob().state, "disabled");
  assert.equal(receiptSettings("hu", {}).mode, "disabled");
  assert.equal(receiptSettings("hu", { ...env, APP_ENV: "staging" }).mode, "disabled");
  assert.equal(receiptSettings("hu", { ...env, PAYPAL_MODE: "sandbox" }).mode, "disabled");
  assert.throws(() => confirmationMessage(order, { ...env, ORDER_EMAIL_MODE: "test" }));
  assert.throws(() => confirmationMessage({ ...order, email: "a@example.com,b@example.com" }, env));
  assert.throws(() => confirmationMessage({ ...order, confirmation: { ...order.confirmation, termsUrl: "http://example.org" } }, env));
});
