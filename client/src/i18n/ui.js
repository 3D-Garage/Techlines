import hu from "./hu.json";
import en from "./en.json";

export function formatUi(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

// Known UI and API messages can be rendered in either language. Unexpected
// server text is not displayed verbatim, but each screen provides a useful fallback.
const byText = new Map([
  ...Object.entries(hu.ui).map(([key, text]) => [text, key]),
  ...Object.entries(en.ui).map(([key, text]) => [text, key]),
  ["Invalid email or password", "invalidCredentials"],
  ["Invalid email or password.", "invalidCredentials"],
  ["A complete, valid shipping address is required.", "invalidShippingAddress"],
  ["Invalid country or postal code.", "invalidShippingCountryOrPostalCode"],
]);

export function localizeUiError(message, ui, fallback) {
  if (typeof message !== "string") return fallback;
  if (Object.hasOwn(ui, message)) return ui[message];
  const key = byText.get(message.trim());
  if (key) return ui[key];
  const sizeError = /^A fájl legfeljebb ([\d.,\s]+ (?:B|KB|MB)) lehet\.$/.exec(message);
  if (sizeError) return formatUi(ui.fileMustBeNoLargerThanSize, { size: sizeError[1] });
  return fallback;
}

const checkoutErrorKeys = new Map([
  ["INVALID_SHIPPING_ADDRESS", "invalidShippingAddress"],
  ["INVALID_SHIPPING_COUNTRY", "invalidShippingCountry"],
  ["INVALID_SHIPPING_POSTAL_CODE", "invalidShippingPostalCode"],
]);

export function localizeCheckoutError(error, ui) {
  const message = checkoutErrorKeys.get(error?.code) ?? error?.message;
  return localizeUiError(message, ui, ui.thePaymentCouldNotBeCompleted);
}

const customStatuses = {new:"new",review:"underReview",quoted:"quoteSent",accepted:"accepted",printing:"printing",completed:"completed",rejected:"rejected"};
export function customStatusLabel(status, ui) {
  return Object.hasOwn(customStatuses, status) ? ui[customStatuses[status]] : ui.unknownStatus;
}

export function shippingLabel(method, ui) {
  switch (method) {
    case "standard": return ui.standardDelivery2;
    case "express": return ui.expressDelivery2;
    case "foxpost": return ui.foxpostParcelLocker;
    default: return ui.homeDelivery;
  }
}

const paymentStatuses = {
  CREATING: "creating", READY: "ready", PROCESSING: "processing", REVIEW: "underReview2",
  COMPLETED: "completed2", FAILED: "failed", EXPIRED: "expired",
  HELD: "held", RELEASED: "released", CONSUMED: "consumed",
  PROVIDER_ORDER_MISMATCH: "providerOrderMismatch", CAPTURE_WITHOUT_RESERVATION: "captureWithoutReservation",
  PAYMENT_REVIEW_REQUIRED: "paymentReviewRequired", CHECKOUT_CANCELLED: "checkoutCancelled",
  INSUFFICIENT_STOCK: "insufficientStock", PAYMENT_FAILED: "paymentFailed",
  PAYMENT_PENDING: "paymentPending", RECONCILIATION_REQUIRED: "reconciliationRequired",
};

export function paymentStatusLabel(status, ui) {
  if (!status || status === "NONE") return "—";
  return Object.hasOwn(paymentStatuses, status) ? ui[paymentStatuses[status]] : status;
}
