import HttpError from "../services/HttpError.js";
import express from "express";
import User from "../models/User.js";
import asyncHandler from "express-async-handler";
import { beginSession, sessionResponse, verifyAccess } from "../services/sessions.js";
import validator from "validator";
import protectRoute from "../middleware/autMiddleware.js";
import { admin } from "../middleware/autMiddleware.js";
import Order from "../models/Order.js";

const userRoutes = express.Router();

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    throw new HttpError("Email and password are required", 400);
  }
  const user = await User.findOne({ email });
  if (user && (await user.matchPasswords(password))) {
    res.json(await beginSession(user, req.body.code));
  } else {
    throw new HttpError("Invalid email or password", 401);
  }
});

function readAccountFields(body, required = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError("Invalid account data.", 400);
  }

  const fields = {};
  if (required || Object.hasOwn(body, "name")) {
    if (typeof body.name !== "string" || !body.name.trim() || /[\x00-\x1f\x7f]/.test(body.name)) {
      throw new HttpError("A valid name is required.", 400);
    }
    fields.name = body.name.trim();
  }
  if (required || Object.hasOwn(body, "email")) {
    if (typeof body.email !== "string" || !validator.isEmail(body.email.trim())) {
      throw new HttpError("A valid email is required.", 400);
    }
    fields.email = body.email.trim();
  }
  if (required || Object.hasOwn(body, "password")) {
    if (typeof body.password !== "string" || body.password.length < 6 || !body.password.trim()) {
      throw new HttpError("Password must be at least 6 characters.", 400);
    }
    fields.password = body.password;
  }
  return fields;
}

const duplicateEmail = () => new HttpError("We already have an account with that email address.", 400);

const registerUser = asyncHandler(async (req, res) => {
  const fields = readAccountFields(req.body, true);
  if (await User.findOne({ email: fields.email })) throw duplicateEmail();
  let user;
  try {
    user = await User.create(fields);
  } catch (error) {
    if (error.code === 11000) throw duplicateEmail();
    throw error;
  }

  res.status(201).json(await beginSession(user));
});

const updateUserProfile = asyncHandler(async (req, res) => {
  if (req.user._id.toString() !== req.params.id) {
    throw new HttpError("Forbidden", 403);
  }

  const fields = readAccountFields(req.body);
  const user = await User.findById(req.params.id);
  if (!user) {
    throw new HttpError("User not found.", 404);
  }

  if (fields.password || (fields.email && fields.email !== user.email)) {
    const current = req.body.currentPassword;
    if (typeof current !== "string" || !await user.matchPasswords(current)) throw new HttpError("currentPasswordInvalid", 403);
    // Compare-and-set prevents a concurrent reset/logout from being undone.
    user.$where = { password: user.password, "sessions.sid": req.session.sid };
  }
  Object.assign(user, fields);
  let updatedUser;
  try {
    updatedUser = await user.save();
  } catch (error) {
    if (error.code === 11000) throw duplicateEmail();
    throw error;
  }

  if (fields.password) return res.json({ signedOut: true });
  res.json({ _id: updatedUser._id, name: updatedUser.name, email: updatedUser.email,
    isAdmin: updatedUser.isAdmin, createdAt: updatedUser.createdAt });
});

const getUserOrders = asyncHandler(async (req, res) => {
  if (req.user._id.toString() !== req.params.id && !req.user.isAdmin) {
    throw new HttpError("Orders not found.", 404);
  }

  // Archiving only changes the admin work queue, never the customer’s order history.
  const orders = await Order.find({ user: req.params.id }).sort({ createdAt: -1 });
  res.json(orders);
});

const getUsers = asyncHandler(async (_req, res) => {
  const users = await User.find({}).select("-password").sort({ createdAt: -1 });
  res.json(users);
});

const deleteUser = asyncHandler(async (req, res) => {
  if (req.user._id.toString() === req.params.id) {
    throw new HttpError("You cannot remove your own admin account.", 400);
  }

  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) {
    throw new HttpError("User not found.", 404);
  }
  res.json({ _id: user._id });
});

userRoutes.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
userRoutes.post("/refresh", protectRoute, (req, res) => res.json(sessionResponse(req.user, req.session)));
userRoutes.post("/logout", asyncHandler(async (req, res) => {
  // A repeated logout is a no-op. No user or session ID is accepted from the request body.
  const token = /^Bearer +([^ ]+)$/i.exec(req.headers.authorization || "")?.[1];
  let claims;
  try { claims = verifyAccess(token); } catch { throw new HttpError("Invalid session.", 401); }
  await User.updateOne({ _id: claims.id }, { $pull: { sessions: { sid: claims.sid } } });
  res.sendStatus(204);
}));
userRoutes.post("/logout-all", protectRoute, asyncHandler(async (req, res) => {
  const result = await User.updateOne({ _id: req.user._id, "sessions.sid": req.session.sid }, { $set: { sessions: [] } });
  if (!result.matchedCount) throw new HttpError("Session expired.", 401);
  res.sendStatus(204);
}));

userRoutes.route("/login").post(loginUser);
userRoutes.route("/register").post(registerUser);
userRoutes.route("/profile/:id").put(protectRoute, updateUserProfile);
userRoutes.route("/").get(protectRoute, admin, getUsers);
userRoutes.route("/:id").get(protectRoute, getUserOrders).delete(protectRoute, admin, deleteUser);

export default userRoutes;
export { loginUser, registerUser, updateUserProfile, getUserOrders, getUsers, deleteUser };
