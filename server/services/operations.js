import { stat, statfs } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import CheckoutAttempt from "../models/CheckoutAttempt.js";
import CustomOrder from "../models/CustomOrder.js";
import Order from "../models/Order.js";
import { getCustomOrderConfig } from "../config/customOrders.js";
import { checkoutHeartbeat } from "./checkoutService.js";

export function storageSignals(disk, stamp, now) {
  return {
    disk: !disk || !disk.blocks || disk.bavail / disk.blocks < 0.1 || disk.bavail * disk.bsize < 1024 ** 3,
    backup: !stamp || stamp > now || now - stamp > 26 * 3600000,
  };
}

async function sample(now) {
  const root = getCustomOrderConfig().uploadDir;
  const disk = await statfs(root).catch(() => null);
  const marker = await stat(process.env.BACKUP_SUCCESS_FILE || root + "/.backup-ok").catch(() => null);
  const signals = storageSignals(disk, marker?.isFile() && marker.mtimeMs, now);
  signals.worker = now - checkoutHeartbeat() > 180000;
  signals.database = mongoose.connection.readyState !== 1;
  if (!signals.database) {
    try {
      const [review, stuck, mail, custom] = await Promise.all([
        CheckoutAttempt.exists({ status: "REVIEW" }),
        CheckoutAttempt.exists({ status: "PROCESSING", processingStartedAt: { $lte: new Date(now - 15 * 60000) } }),
        Order.exists({ $or: [
          { "confirmation.state": "failed" },
          { "confirmation.state": "queued", "confirmation.attempts": { $gte: 1 } },
          { "confirmation.state": { $in: ["queued", "sending"] }, "confirmation.nextAt": { $lt: new Date(now - 120000) } },
        ] }),
        CustomOrder.exists({ "notification.status": "failed", "notification.attemptedAt": { $gte: new Date(now - 3600000) } }),
      ].map(query => query.maxTimeMS(2000)));
      Object.assign(signals, { review: !!review, processing: !!stuck, smtp: !!(mail || custom) });
    } catch { signals.database = true; }
  }
  return signals;
}

export function mountOperations(app, read = sample, token = process.env.MONITOR_TOKEN) {
  if (!token || token.length < 32) return;
  let lastError = 0;
  app.use((req, res, next) => {
    res.on("finish", () => {
      if (res.statusCode >= 500 && !req.path.startsWith("/health/")) lastError = Date.now();
    });
    next();
  });
  app.get("/health/operations", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const supplied = Buffer.from(req.get("authorization") || "");
    const expected = Buffer.from("Bearer " + token);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return res.sendStatus(404);
    try {
      const now = Date.now();
      res.json({ ...await read(now), http5xx: now - lastError < 300000 });
    } catch { res.status(503).json({ unavailable: true }); }
  });
}
