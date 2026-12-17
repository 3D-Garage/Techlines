import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import validator from "validator";
import Order from "../models/Order.js";

// Freeze the delivery mode and published terms when the checkout is created.
// Never take a recipient, amount or terms URL from the browser.
export function receiptSettings(language, env = process.env) {
  const live = env.NODE_ENV === "production" && (env.APP_ENV ?? "production") === "production" && env.PAYPAL_MODE === "live";
  const mode = live ? "live" : "test";
  return {
    language: language === "en" ? "en" : "hu",
    mode: env.ORDER_EMAIL_MODE === mode ? mode : "disabled",
    termsUrl: env.ORDER_TERMS_URL, termsVersion: env.ORDER_TERMS_VERSION,
  };
}

export function confirmationJob(settings) {
  const { language, mode, termsUrl, termsVersion } = settings || {};
  if (!["test", "live"].includes(mode)) return { state: "disabled" };
  return { language, mode, termsUrl, termsVersion, state: "queued", nextAt: new Date() };
}

function mailbox(value) {
  if (typeof value !== "string" || /[\s,;<>]/.test(value) ||
      !validator.isEmail(value, { allow_display_name: false, allow_utf8_local_part: false })) {
    throw new Error("Invalid confirmation mailbox");
  }
  return value;
}

const line = value => String(value ?? "").replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, " ").trim();

export function confirmationMessage(order, env = process.env) {
  const job = order.confirmation;
  if (!job || job.mode === "disabled" || receiptSettings(job.language, env).mode !== job.mode) {
    throw new Error("Confirmation mode mismatch");
  }
  const from = mailbox(env.SMTP_FROM);
  const to = mailbox(job.mode === "test" ? env.ORDER_EMAIL_TEST_TO : order.email);
  const replyTo = mailbox(env.ORDER_SUPPORT_EMAIL);
  const terms = new URL(job.termsUrl);
  const version = line(job.termsVersion);
  if (!version || terms.protocol !== "https:" || terms.username || terms.password) throw new Error("Missing terms");
  const en = job.language === "en";
  const money = n => Number(n).toLocaleString(en ? "en-GB" : "hu-HU") + " Ft";
  const address = order.shippingAddress;
  const delivery = order.shippingMethod === "foxpost"
    ? "FOXPOST – " + line(order.foxpostLocker.name) + ", " + line(order.foxpostLocker.address)
    : [order.shippingMethod === "express" ? (en ? "Express" : "Expressz") : (en ? "Standard" : "Normál"),
        line(address.postalCode), line(address.city), line(address.address), line(address.country)].join(", ");
  const title = en ? "Order confirmation" : "Rendelés visszaigazolása";
  const text = [
    "3D Garage – " + title, "#" + order._id, "",
    (en ? "Payment received via PayPal." : "A PayPal-fizetés beérkezett."), "",
    ...order.orderItems.map(item => line(item.name) + " – " + item.qty + " × " + money(item.price) + " = " + money(item.qty * item.price)),
    "", (en ? "Subtotal: " : "Részösszeg: ") + money(order.totalPrice - order.shippingPrice),
    (en ? "Shipping: " : "Szállítási díj: ") + money(order.shippingPrice),
    (en ? "Total paid: " : "Kifizetett végösszeg: ") + money(order.totalPrice), "",
    (en ? "Delivery: " : "Átvétel: ") + delivery,
    (en ? "Contact: " : "Kapcsolat: ") + replyTo,
    (en ? "Terms and conditions" : "Általános szerződési feltételek") + " (" + version + "): " + terms.href,
  ].join("\n");
  return {
    from, to, replyTo, subject: "3D Garage – " + title + " #" + order._id, text,
    messageId: "<order-" + order._id + "@" + from.split("@")[1] + ">",
    disableFileAccess: true, disableUrlAccess: true,
  };
}

export async function sendConfirmation(order, env = process.env) {
  const message = confirmationMessage(order, env);
  const host = env.SMTP_HOST;
  const port = Number(env.SMTP_PORT || 587);
  const secure = env.SMTP_SECURE === "true";
  if (!host || /\s/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !["true", "false"].includes(env.SMTP_SECURE || "false") || Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS)) {
    throw new Error("Invalid SMTP settings");
  }
  const localTest = order.confirmation.mode === "test" && host === "127.0.0.1" && !env.SMTP_USER;
  const transport = nodemailer.createTransport({
    host, port, secure, requireTLS: !secure && !localTest,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 15000, dnsTimeout: 5000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const result = await transport.sendMail(message);
    if (result.rejected?.length || !result.accepted?.some(address => address.toLowerCase() === message.to.toLowerCase())) {
      throw new Error("SMTP recipient not accepted");
    }
  } finally { transport.close(); }
}

const delays = [60000, 300000, 1800000, 7200000];
export async function deliverNext({ send = sendConfirmation, now = new Date(), mode = receiptSettings().mode } = {}) {
  if (!["test", "live"].includes(mode)) return false;
  const lease = randomUUID();
  const order = await Order.findOneAndUpdate({
    paymentStatus: "COMPLETED", paidAt: { $ne: null }, paypalCaptureId: { $ne: null },
    "confirmation.mode": mode, "confirmation.state": { $in: ["queued", "sending"] },
    "confirmation.nextAt": { $lte: now },
  }, {
    $set: { "confirmation.state": "sending", "confirmation.lease": lease,
      "confirmation.nextAt": new Date(now.getTime() + 120000) },
    $inc: { "confirmation.attempts": 1 },
  }, { sort: { "confirmation.nextAt": 1 }, new: true }).select("+confirmation");
  if (!order) return false;
  const owner = { _id: order._id, "confirmation.lease": lease };
  try {
    await send(order);
  } catch {
    const delay = delays[order.confirmation.attempts - 1];
    await Order.updateOne(owner, {
      $set: { "confirmation.state": delay ? "queued" : "failed",
        "confirmation.nextAt": delay ? new Date(now.getTime() + delay) : null },
      $unset: { "confirmation.lease": 1 },
    });
    console.error("Order confirmation delivery failed");
    return true;
  }
  // An ambiguous database write after SMTP acceptance must never trigger a payment retry.
  await Order.updateOne(owner, {
    $set: { "confirmation.state": "sent", "confirmation.sentAt": new Date() },
    $unset: { "confirmation.lease": 1, "confirmation.nextAt": 1 },
  });
  return true;
}

export function startConfirmationWorker() {
  if (receiptSettings().mode === "disabled") return;
  let running = false;
  const poll = async () => {
    if (running) return;
    running = true;
    try {
      for (let i = 0; i < 20; i++) {
        if (!await deliverNext()) break;
      }
    } catch { console.error("Order confirmation worker unavailable"); }
    finally { running = false; }
  };
  const timer = setInterval(poll, 15000);
  timer.unref();
  void poll();
  return () => clearInterval(timer);
}
