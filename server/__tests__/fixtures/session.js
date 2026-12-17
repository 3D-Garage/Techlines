import jwt from "jsonwebtoken";

export const testSession = (mfa = false) => ({ sid: "fixture-session", mfa, until: new Date(Date.now() + 3600000) });
export const testToken = (id, options = { expiresIn: "15m" }) =>
  jwt.sign({ id: String(id), sid: "fixture-session" }, process.env.TOKEN_SECRET, options);
