const sandbox = "https://api-m.sandbox.paypal.com";
const live = "https://api-m.paypal.com";

// NODE_ENV=production is also used for optimized staging builds.
export function paypalEndpoint(env = process.env) {
  const deployment = env.APP_ENV ?? env.NODE_ENV ?? "development";
  const production = deployment === "production";
  if (production) {
    if (env.NODE_ENV !== "production" || env.PAYPAL_MODE !== "live" || env.PAYPAL_BASE_URL !== live) {
      throw new Error("Explicit production PayPal configuration required");
    }
    return live;
  }
  if (!["development", "test", "staging"].includes(deployment)
      || (env.NODE_ENV === "production" && deployment !== "staging")
      || (env.PAYPAL_MODE ?? "sandbox") !== "sandbox"
      || (env.PAYPAL_BASE_URL ?? sandbox) !== sandbox) {
    throw new Error("Invalid PayPal sandbox configuration");
  }
  return sandbox;
}

export function validatePayPalConfig(env = process.env) {
  const endpoint = paypalEndpoint(env);
  const credentials = [env.PAYPAL_CLIENT_ID, env.PAYPAL_CLIENT_SECRET, env.PAYPAL_MERCHANT_ID];
  if (credentials.some(value => !value || /\s/.test(value) || /^(replace[-_]|your[-_]|changeme$)/i.test(value))) {
    throw new Error("PayPal configuration is incomplete");
  }
  if (endpoint === live && credentials.some(value => /^(test[-_]|sandbox[-_])/i.test(value))) {
    throw new Error("Invalid production PayPal credentials");
  }
}
