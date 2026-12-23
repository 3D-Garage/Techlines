import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import HttpError from "./HttpError.js";
import { matchStep, openFactor } from "./totp.js";

function lifetime() {
  const seconds = Number(process.env.ACCESS_TOKEN_SECONDS ?? 900);
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 1800) throw new Error("Invalid access lifetime");
  return seconds;
}

function signingKey() {
  const secret = process.env.TOKEN_SECRET;
  if (!secret || (process.env.NODE_ENV === "production" && (secret.length < 32 || secret.startsWith("replace-")))) {
    throw new Error("Invalid signing configuration");
  }
  return secret;
}

export function newSession(mfa = false) {
  return { sid: randomUUID(), until: new Date(Date.now() + 8 * 3600000), mfa };
}

export function sessionResponse(user, session) {
  const now = Math.floor(Date.now() / 1000);
  const exp = Math.min(now + lifetime(), Math.floor(session.until.getTime() / 1000));
  if (exp <= now) throw new HttpError("Session expired.", 401);
  const token = jwt.sign({ id: String(user._id), sid: session.sid, exp }, signingKey(), { algorithm: "HS256" });
  return { _id: user._id, name: user.name, email: user.email, isAdmin: user.isAdmin,
    createdAt: user.createdAt, token, expiresAt: exp * 1000 };
}

export function verifyAccess(token) {
  const data = jwt.verify(token, signingKey(), { algorithms: ["HS256"], maxAge: lifetime() });
  if (typeof data.id !== "string" || !data.id || typeof data.sid !== "string" || !data.sid ||
      !Number.isInteger(data.exp)) throw new Error("Invalid session");
  return data;
}

export async function beginSession(user, code) {
  const session = newSession(user.isAdmin === true);
  // Match the exact password hash and role verified before the asynchronous bcrypt check.
  const filter = { _id: user._id, password: user.password, isAdmin: user.isAdmin };
  const update = { $push: { sessions: { $each: [session], $slice: -12 } } };
  if (user.isAdmin) {
    const account = await User.findById(user._id).select("+factor");
    if (!account?.factor) throw new HttpError("mfaEnrollmentRequired", 403);
    if (!code) throw new HttpError("mfaRequired", 401);
    const step = matchStep(openFactor(user._id, account.factor), code);
    if (step === null) throw new HttpError("mfaInvalid", 401);
    filter.factor = account.factor;
    filter.$or = [{ factorStep: { $exists: false } }, { factorStep: { $lt: step } }];
    update.$set = { factorStep: step };
  }
  const response = sessionResponse(user, session);
  const result = await User.updateOne(filter, update);
  if (!result.matchedCount) throw new HttpError(user.isAdmin ? "mfaInvalid" : "Session expired.", 401);
  return response;
}
