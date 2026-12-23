import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import validator from "validator";
import { existsSync } from "node:fs";
import User from "../models/User.js";

export async function provision(email) {
  if (!validator.isEmail(email || "") || email !== email.toLowerCase()) throw new Error("Use a lowercase mailbox");
  await User.init();
  // Never promote an existing account or emit a temporary password.
  await User.create({ email, name: "Administrator", isAdmin: true, password: randomBytes(36).toString("base64") });
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  try {
    if (!existsSync(new URL("./account-maintenance.js", import.meta.url))) throw new Error("Install #30 first");
    await mongoose.connect(process.env.MONGO_URI);
    await provision(process.env.NEW_ADMIN_EMAIL);
    console.log("Created. Complete operator reset-password and enroll before login.");
  } catch {
    console.error("Provisioning failed. Check MFA tooling, database and existing accounts.");
    process.exitCode = 1;
  } finally { await mongoose.disconnect(); }
}
