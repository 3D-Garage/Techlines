import HttpError from "../services/HttpError.js";
import { verifyAccess } from "../services/sessions.js";
import asyncHandler from "express-async-handler";
import User from "../models/User.js";

const protectRoute = asyncHandler(async (req, _res, next) => {
  const authorization = req.headers.authorization;
  const token = typeof authorization === "string"
    ? /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i.exec(authorization)?.[1]
    : undefined;
  if (!token) {
    throw new HttpError("Not authorized, no valid Bearer token.", 401);
  }

  let decoded;
  try {
    decoded = verifyAccess(token);
  } catch {
    throw new HttpError("Not authorized, token failed.", 401);
  }
  const user = await User.findById(decoded.id).select("-password +sessions");
  const session = user?.sessions?.find(item => item.sid === decoded.sid);
  if (!session || String(user._id) !== decoded.id || !(session.until > new Date()) ||
      (user.isAdmin === true) !== session.mfa) {
    throw new HttpError("Not authorized, session expired.", 401);
  }
  req.session = session;
  req.user = user;
  next();
});

const admin = (req, _res, next) => {
  if (req.user?.isAdmin === true && req.session?.mfa === true) {
    return next();
  }

  throw new HttpError("Not authorized as an admin.", 403);
};

export { protectRoute, admin };
export default protectRoute;
