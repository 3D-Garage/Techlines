import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import User from "../models/User.js";
import { matchStep, openFactor, sealFactor } from "./totp.js";

// Privileged offline commands only. No HTTP route can disable or reset MFA.
function authorizeOperator(value) {
  const hash = process.env.AUTH_OPERATOR_SHA256;
  if (!/^[a-f\d]{64}$/i.test(hash || "") || !value ||
      !timingSafeEqual(createHash("sha256").update(value).digest(), Buffer.from(hash, "hex"))) {
    throw new Error("Operator verification failed");
  }
}

export async function maintainAccount({ action, email, password, code, operator, newPassword, verifyNew }) {
  if (!["enroll", "replace", "recover", "reset-password"].includes(action)) throw new Error("Invalid action");
  const user = await User.findOneAndUpdate({
    email, $or: [{ maintenanceAt: { $exists: false } }, { maintenanceAt: { $lt: new Date(Date.now() - 60000) } }],
  }, { $set: { maintenanceAt: new Date() } }, { new: true }).select("+factor +factorStep");
  if (!user) throw new Error("Account missing or try again later");
  if (action === "recover" || action === "reset-password") authorizeOperator(operator);
  if (action === "reset-password") {
    if (typeof newPassword !== "string" || newPassword.trim().length < 12 || Buffer.byteLength(newPassword) > 72) {
      throw new Error("Invalid new password");
    }
    user.$where = { password: user.password };
    user.password = newPassword;
    await user.save();
    return;
  }
  if (!user.isAdmin || !await user.matchPasswords(password)) throw new Error("Account verification failed");
  if (action === "enroll" ? Boolean(user.factor) : !user.factor) throw new Error("Wrong enrollment state");
  const filter = { _id: user._id, password: user.password, isAdmin: true, factor: user.factor || { $exists: false } };
  if (action === "replace") {
    const previous = matchStep(openFactor(user._id, user.factor), code);
    if (previous === null || previous <= (user.factorStep ?? -1)) throw new Error("Invalid previous code");
    filter.factorStep = user.factorStep ?? { $exists: false };
  }
  const secret = randomBytes(20);
  const factor = sealFactor(user._id, secret);
  const step = matchStep(secret, await verifyNew(secret));
  if (step === null) throw new Error("Confirmation failed");
  const result = await User.updateOne(filter, { $set: { factor, factorStep: step, sessions: [] } });
  if (!result.matchedCount) throw new Error("Account changed during enrollment");
}
