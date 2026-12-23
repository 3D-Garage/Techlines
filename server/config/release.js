import { validatePayPalConfig } from "./paypal.js";

export function checkRelease(env = process.env) {
  if (env.NODE_ENV !== "production") return;
  const target = env.APP_ENV ?? "production";
  const invalid = () => { throw new Error("Invalid release settings. Check the deployment guide."); };
  if (!["production", "staging"].includes(target)) invalid();
  validatePayPalConfig(env);
  if (!env.TOKEN_SECRET || env.TOKEN_SECRET.length < 32 ||
      new Set(env.TOKEN_SECRET).size < 10 || /replace|example|change.?me|sample|development|your[-_]/i.test(env.TOKEN_SECRET)) invalid();
  if (Object.keys(env).some(k => k.startsWith("SEED_") && env[k])) invalid();
  if (env.AUTH_OPERATOR_SHA256 || (env.MFA_KEY && !/^[a-f0-9]{64}$/i.test(env.MFA_KEY))) invalid();
  if (!env.APP_BASE_URL || env.APP_BASE_URL !== env.CORS_ORIGIN ||
      !env.APP_BASE_URL.startsWith("https://") || new URL(env.APP_BASE_URL).origin !== env.APP_BASE_URL ||
      (env.STOREFRONT_CSP_MODE || "enforce") !== "enforce") invalid();
  if (!/^mongodb(\+srv)?:\/\//.test(env.MONGO_URI) ||
      env.MONGO_URI.split("?")[0].split("/").pop() !== "techlines_" + target) invalid();
  if (env.ORDER_EMAIL_MODE && !["off", target === "production" ? "live" : "test"].includes(env.ORDER_EMAIL_MODE)) invalid();
}
