import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import HttpError from "./HttpError.js";

const conflict = () => new HttpError("Check payment, event reference and return quantities.", 409);
const actions = ["refund", "dispute", "release", "hold", "restock", "discard"];
export async function recordEvent(id, actor, body = {}) {
  const { action, reference } = body;
  const refund = action === "refund";
  const returned = ["restock", "discard"].includes(action);
  const amount = refund ? body.amount : 0;
  const qty = returned ? body.qty : 0;
  const product = returned ? body.product : "";
  if (!mongoose.isObjectIdOrHexString(id) || !actions.includes(action) ||
      typeof reference !== "string" || !/^[A-Za-z0-9._/-]{3,80}$/.test(reference) ||
      (refund && (!Number.isSafeInteger(amount) || amount <= 0)) ||
      (returned && (!Number.isSafeInteger(qty) || qty <= 0 || !mongoose.isObjectIdOrHexString(product)))) {
    throw new HttpError("Invalid event.", 400);
  }
  const key = reference.toUpperCase();
  await mongoose.connection.transaction(async session => {
    const order = await Order.findById(id).select("+aftercare").session(session);
    if (!order || order.paymentStatus !== "COMPLETED" || !order.paidAt || !order.paypalCaptureId || !order.checkoutId) throw conflict();
    const events = order.aftercare || [];
    const previous = events.find(e => e.key === key);
    if (previous) {
      if (previous.action !== action || previous.amount !== amount || previous.product !== product || previous.qty !== qty) throw conflict();
      return;
    }
    const change = {};
    if (refund) {
      change.refunded = (order.refunded || 0) + amount;
      if (change.refunded > order.totalPrice) throw conflict();
      if (change.refunded === order.totalPrice) change.fullyRefunded = true;
    } else if (returned) {
      const item = order.orderItems.find(i => String(i.product_id) === product);
      const processed = events.filter(e => e.product === product).reduce((sum, e) => sum + e.qty, 0);
      if (!item || processed + qty > item.qty) throw conflict();
      if (!order.isDelivered) change.returnHold = true;
      if (action === "restock") {
        const updated = await Product.updateOne({ _id: product }, { $inc: { stock: qty, inventoryVersion: 1 } }, { session });
        if (!updated.matchedCount) throw conflict();
      }
    } else {
      if (action === "dispute" ? order.disputed : !order.disputed && !order.manualHold) throw conflict();
      change.disputed = action === "dispute";
      change.manualHold = action === "hold";
    }
    const event = { key, action, actor, at: new Date(), product, qty, amount };
    await Order.updateOne({ _id: id }, { $set: change, $push: { aftercare: event } }, { session });
  });
}
