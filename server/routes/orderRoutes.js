import { receiptSettings } from "../services/orderConfirmation.js";
import HttpError from "../services/HttpError.js";
import express from "express";
import asyncHandler from "express-async-handler";
import Order from "../models/Order.js";
import CheckoutAttempt from "../models/CheckoutAttempt.js";
import mongoose from "mongoose";
import protectRoute, { admin } from "../middleware/autMiddleware.js";
import { ownedCheckout, checkoutResponse, processCheckout, __setPayPalService } from "../services/checkoutService.js";

const orderRoutes = express.Router();
export { __setPayPalService };
export const __resetPayPalService = () => __setPayPalService(null);
export const createOrder = (_req, res) => res.status(410).json({ message: "Use /api/paypal/create-order and /api/orders/confirm." });
export const confirmOrder = asyncHandler(async (req, res) => {
  const attempt = await ownedCheckout(req.body?.checkoutId, req.user);
  await processCheckout(attempt._id);
  const result = await checkoutResponse(await ownedCheckout(String(attempt._id), req.user));
  if (result.status === "COMPLETED" && result.order) return res.json(result.order);
  return res.status(["FAILED", "EXPIRED"].includes(result.status) ? 409 : 202).json(result);
});
export const getOrders = asyncHandler(async (req, res) => {
  const archived = req.query.archived === "true";
  const orders = await Order.find({ archivedAt: { $exists: archived } })
    .sort(archived ? { archivedAt: -1 } : { createdAt: -1 }).select("+confirmation +invoiceNumber").lean();
  res.json(orders.map(({ confirmation, ...order }) => ({
    ...order,
    ...(confirmation && { confirmation: {
      state: confirmation.state, attempts: confirmation.attempts, sentAt: confirmation.sentAt,
      nextAt: confirmation.state === "queued" ? confirmation.nextAt : undefined,
    } }),
  })));
});
export const getOrder = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) { throw new HttpError("Order not found.", 404); }
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) { throw new HttpError("Order not found.", 404); }
  res.json(order);
});
// Keep the state check and the write atomic, including concurrent admin requests.
async function updateArchive(id, restore) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError("Order not found.", 404);
  const filter = restore
    ? { archivedAt: { $exists: true } }
    : {
        archivedAt: { $exists: false },
        paymentStatus: "COMPLETED", paidAt: { $ne: null },
        isDelivered: true, deliveredAt: { $ne: null },
      };
  const change = restore ? { $unset: { archivedAt: 1 } } : { $set: { archivedAt: new Date() } };
  const order = await Order.findOneAndUpdate({ _id: id, ...filter }, change, { new: true, projection: { _id: 1 } });
  if (order) return { _id: order._id };
  if (!await Order.exists({ _id: id })) throw new HttpError("Order not found.", 404);
  throw new HttpError(restore ? "Order is not archived." : "Only paid and delivered active orders can be archived.", 409);
}

export const deleteOrder = asyncHandler(async (req, res) => {
  res.json(await updateArchive(req.params.id, false));
});
export const restoreOrder = asyncHandler(async (req, res) => {
  res.json(await updateArchive(req.params.id, true));
});
export const setDelivered = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) { throw new HttpError("Order not found.", 404); }
  const proof = order.checkoutId && await CheckoutAttempt.findOne({ _id: order.checkoutId, user: order.user, order: order._id,
    status: "COMPLETED", paypalOrderId: order.paypalOrderId, paypalCaptureId: order.paypalCaptureId });
  if (order.archivedAt || order.paymentStatus !== "COMPLETED" || !order.paidAt || !order.paypalOrderId || !order.paypalCaptureId || !proof) {
    throw new HttpError("Only a verified paid catalog order can be delivered.", 409);
  }
  order.isDelivered = true;
  order.deliveredAt = new Date();
  res.json(await order.save());
});
export const retryConfirmation = asyncHandler(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new HttpError("Order not found.", 404);
  const mode = receiptSettings().mode;
  if (mode === "disabled") throw new HttpError("Confirmation service unavailable.", 503);
  const result = await Order.updateOne({
    _id: req.params.id, paymentStatus: "COMPLETED", paidAt: { $ne: null }, paypalCaptureId: { $ne: null },
    "confirmation.mode": mode, "confirmation.state": "failed",
  }, { $set: { "confirmation.state": "queued", "confirmation.nextAt": new Date(), "confirmation.attempts": 0 } });
  if (!result.matchedCount) throw new HttpError("Only failed confirmations can be retried.", 409);
  res.status(202).json({ state: "queued" });
});
// Link a manually issued invoice once. Clients cannot issue or replace documents here.
orderRoutes.post("/:id/invoice", protectRoute, admin, asyncHandler(async (req, res) => {
  const number = req.body?.number;
  if (!mongoose.isObjectIdOrHexString(req.params.id) || typeof number !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/.test(number)) {
    throw new HttpError("Invalid invoice reference.", 400);
  }
  const invoiceNumber = number.toUpperCase();
  try {
    const result = await Order.updateOne({
      _id: req.params.id, paymentStatus: "COMPLETED", paypalCaptureId: { $ne: null }, paidAt: { $ne: null },
      billingAddress: { $ne: null }, invoiceNumber: { $exists: false },
    }, { $set: { invoiceNumber, invoicedAt: new Date(), invoicedBy: req.user._id } });
    if (result.matchedCount || await Order.exists({ _id: req.params.id, invoiceNumber })) return res.json({ invoiceNumber });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  throw new HttpError("Check existing invoice and payment.", 409);
}));
orderRoutes.post("/:id/confirmation/retry", protectRoute, admin, retryConfirmation);
orderRoutes.route("/").post(createOrder).get(protectRoute, admin, getOrders);
orderRoutes.post("/confirm", protectRoute, confirmOrder);
orderRoutes.post("/:id/restore", protectRoute, admin, restoreOrder);
orderRoutes.route("/:id").get(protectRoute, getOrder).delete(protectRoute, admin, deleteOrder).put(protectRoute, admin, setDelivered);
export default orderRoutes;
