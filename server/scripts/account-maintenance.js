import "dotenv/config";
import mongoose from "mongoose";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { maintainAccount } from "../services/accountMaintenance.js";
import { base32 } from "../services/totp.js";

const action = process.argv[2];
if (!process.stdin.isTTY || !["enroll", "replace", "recover", "reset-password"].includes(action)) {
  throw new Error("Use a private terminal and choose enroll, replace, recover or reset-password.");
}
const input = createInterface({
  input: process.stdin, terminal: true, historySize: 0,
  output: new Writable({ write(_chunk, _encoding, done) { done(); } }),
});
async function hidden(prompt) {
  process.stdout.write(prompt + " (hidden): ");
  const value = await input.question("", { signal: AbortSignal.timeout(180000) });
  process.stdout.write("\n");
  return value;
}
async function verifyNew(secret) {
  const dir = await mkdtemp(join(tmpdir(), "techlines-"));
  const file = join(dir, "enrollment.txt");
  try {
    await writeFile(file, base32(secret), { flag: "wx", mode: 0o600 });
    console.log("Add the key in this temporary private file to the authenticator:", file);
    console.log("Choose time-based SHA1, six digits, 30 seconds. Close the file after setup.");
    return await hidden("New authenticator code");
  } finally { await rm(dir, { recursive: true, force: true }); }
}
try {
  const email = await hidden("Account email");
  const operator = ["recover", "reset-password"].includes(action) ? await hidden("Operator passphrase") : undefined;
  const password = action !== "reset-password" ? await hidden("Current account password") : undefined;
  const code = action === "replace" ? await hidden("Previous authenticator code") : undefined;
  const newPassword = action === "reset-password" ? await hidden("New password") : undefined;
  if (newPassword !== undefined && newPassword !== await hidden("Repeat new password")) throw new Error();
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await maintainAccount({ action, email, password, code, operator, newPassword, verifyNew });
  console.log("Completed. Previous sessions revoked. For MFA, wait for the next code before login.");
} catch {
  console.error("Maintenance failed. Check credentials, configuration and account state. Wait one minute before retrying.");
  process.exitCode = 1;
} finally {
  input.close();
  await mongoose.disconnect();
}
