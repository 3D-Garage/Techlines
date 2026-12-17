import { fork } from "node:child_process";
import { maintainAccount } from "../services/accountMaintenance.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { createHash, createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import User from "../models/User.js";
import { sealFactor, openFactor, matchStep, base32 } from "../services/totp.js";

let db, first, second;
const password = "test-password";
const secret = Buffer.from("12345678901234567890");
async function listen() {
  const app = createApp().listen(0, "127.0.0.1");
  await once(app, "listening");
  return app;
}
before(async () => {
  process.env.TOKEN_SECRET = "test-session-secret";
  process.env.MFA_KEY = "ab".repeat(32);
  db = await MongoMemoryServer.create({ binary: { downloadDir: resolve(".test-artifacts/mongodb") } });
  await mongoose.connect(db.getUri());
  first = await listen();
  second = await listen();
});
after(async () => {
  first?.close();
  second?.close();
  await mongoose.disconnect();
  await db?.stop();
});

async function call(path, token, body, server = first, method = body ? "POST" : "GET") {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/users${path}`, {
    method, headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: JSON.stringify(body),
  });
  assert.equal(response.headers.get("set-cookie"), null);
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}
const login = (email, code) => call("/login", null, { email, password, code });
const refresh = (token, server) => call("/refresh", token, {}, server);

test("logout revokes copied JWTs across instances and restarts, while other devices survive", async () => {
  const email = "devices@example.com";
  const { data: a } = await call("/register", null, { name: "Devices", email, password });
  const { data: b } = await login(email);
  assert.equal((await call("/logout", null, {})).status, 401);
  const claims = jwt.verify(a.token, process.env.TOKEN_SECRET);
  assert.equal(claims.exp - claims.iat, 900);
  const parallel = await Promise.all([refresh(a.token), refresh(a.token, second)]);
  for (const result of parallel) {
    assert.equal(result.status, 200);
    assert.equal(jwt.decode(result.data.token).sid, claims.sid);
  }
  assert.equal((await call("/logout", a.token, { sid: jwt.decode(b.token).sid })).status, 204);
  assert.equal((await call("/logout", a.token, {})).status, 204);
  assert.equal((await call("/" + a._id, a.token, undefined, second)).status, 401);
  for (const result of parallel) assert.equal((await refresh(result.data.token)).status, 401);
  await new Promise(resolve => first.close(resolve));
  await mongoose.disconnect();
  await mongoose.connect(db.getUri());
  first = await listen();
  assert.equal((await refresh(a.token)).status, 401);
  assert.equal((await refresh(b.token)).status, 200);
  assert.equal((await call("/logout-all", b.token, {})).status, 204);
  assert.equal((await refresh(b.token, second)).status, 401);
});

test("legacy, wrong-signature, expired, foreign and past-absolute-limit sessions fail", async () => {
  const { data } = await call("/register", null, { name: "Expiry", email: "expiry@example.com", password });
  const { id, sid } = jwt.decode(data.token);
  const foreign = await User.create({ name: "Other", email: "other@example.com", password });
  const sign = (payload, expiresIn = "15m", key = process.env.TOKEN_SECRET) => jwt.sign(payload, key, { expiresIn });
  for (const token of [sign({ id }, "60d"), sign({ id, sid }, -1), sign({ id, sid }, "15m", "wrong"),
    sign({ id: String(foreign._id), sid })]) assert.equal((await refresh(token)).status, 401);
  await User.updateOne({ _id: id }, { $set: { "sessions.0.until": new Date(0) } });
  assert.equal((await refresh(data.token)).status, 401);
});

test("password change requires reauthentication and atomically signs out all devices, including reset", async () => {
  const email = "change@example.com";
  const { data: a } = await call("/register", null, { name: "Change", email, password });
  const { data: b } = await login(email);
  const change = currentPassword => call("/profile/" + a._id, a.token, { currentPassword, password: "next-password" }, first, "PUT");
  assert.equal((await change("wrong")).status, 403);
  assert.equal((await refresh(b.token)).status, 200);
  assert.deepEqual((await change(password)).data, { signedOut: true });
  for (const device of [a, b]) assert.equal((await refresh(device.token)).status, 401);
  const next = await call("/login", null, { email, password: "next-password" });
  assert.equal(next.status, 200);
  const user = await User.findById(a._id);
  user.password = "operator-reset-password";
  await user.save();
  assert.equal((await refresh(next.data.token)).status, 401);
});

test("RFC 6238 vector and encrypted binding to one account", () => {
  assert.equal(base32(secret), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(matchStep(secret, "287082", 59000), 1);
  assert.throws(() => openFactor("other", sealFactor("owner", secret)));
});

test("password alone never grants admin access and only one concurrent OTP succeeds", async () => {
  const email = "admin@example.com";
  const admin = await User.create({ name: "Admin", email, password, isAdmin: true });
  assert.equal((await login(email)).status, 403);
  const factor = sealFactor(admin._id, secret);
  await User.updateOne({ _id: admin._id }, { $set: { factor } });
  assert.equal((await login(email)).status, 401);
  assert.equal((await login(email, "bad")).status, 401);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const code = String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1000000).padStart(6, "0");
  const results = await Promise.all([login(email, code), login(email, code)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
  const { token } = results.find(r => r.status === 200).data;
  const list = await call("", token);
  assert.equal(list.status, 200);
  assert.ok(list.data.every(u => !u.sessions && !u.factor && !u.password && !u.factorStep));
  await User.updateOne({ _id: admin._id }, { $set: { "sessions.0.mfa": false } });
  assert.equal((await call("", token)).status, 401);
});

test("operator enrollment, recovery and password reset never grant a password-only admin session", async () => {
  const email = "maintenance@example.com";
  const operator = "offline-operator-fixture";
  process.env.AUTH_OPERATOR_SHA256 = createHash("sha256").update(operator).digest("hex");
  const admin = await User.create({ name: "Maintainer", email, password, isAdmin: true });
  const resetLimit = () => User.updateOne({ _id: admin._id }, { $unset: { maintenanceAt: 1 } });
  const read = () => User.findById(admin._id).select("+factor +sessions");
  const verifyNew = async bytes => {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const h = createHmac("sha1", bytes).update(counter).digest();
    return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(6, "0");
  };
  const options = { email, password, verifyNew };
  await assert.rejects(maintainAccount({ ...options, action: "enroll", verifyNew: async () => "bad" }));
  assert.equal((await read()).factor, undefined);
  await assert.rejects(maintainAccount({ ...options, action: "enroll" }), /try again later/);
  await resetLimit();
  await maintainAccount({ ...options, action: "enroll" });
  const original = (await read()).factor;
  assert.ok(original);
  for (const action of ["replace", "recover", "enroll"]) {
    await resetLimit();
    await assert.rejects(maintainAccount({ ...options, action, code: "bad" }));
    assert.equal((await read()).factor, original);
  }
  await resetLimit();
  await maintainAccount({ ...options, action: "recover", operator });
  const recovered = (await read()).factor;
  assert.notEqual(recovered, original);
  assert.equal((await login(email)).status, 401);
  await resetLimit();
  await maintainAccount({ action: "reset-password", email, operator, newPassword: "independent-password" });
  assert.equal((await read()).factor, recovered);
  assert.equal((await call("/login", null, { email, password: "independent-password" })).status, 401);
});

test("access is bearer-only and refresh attempts are limited", async () => {
  const server = await listen();
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/users/refresh`, {
      method: "POST", headers: { Cookie: "token=test" },
    });
    assert.equal(response.status, 401);
    for (let i = 0; i < 59; i++) assert.equal((await refresh("bad", server)).status, 401);
    assert.equal((await refresh("bad", server)).status, 429);
  } finally { server.close(); }
});

test("independent processes share revocation after a server restart", async () => {
  const { data } = await call("/register", null, { name: "Process", email: "process@example.com", password });
  async function replica(check) {
    const child = fork(new URL("./fixtures/sessionServer.js", import.meta.url), [], {
      env: { ...process.env, QA_MONGO_URI: db.getUri() },
    });
    try {
      const [port] = await Promise.race([
        once(child, "message"), once(child, "exit").then(() => { throw new Error("Replica exited"); }),
      ]);
      await check({ address: () => ({ port }) });
    } finally {
      if (child.connected) {
        const exit = once(child, "exit");
        child.disconnect();
        await exit;
      }
    }
  }
  await replica(async server => {
    assert.equal((await refresh(data.token, server)).status, 200);
    assert.equal((await call("/logout", data.token, {})).status, 204);
    assert.equal((await refresh(data.token, server)).status, 401);
  });
  await replica(async server => assert.equal((await refresh(data.token, server)).status, 401));
});

test("configured access expiry cannot extend the absolute session deadline", async () => {
  const account = { name: "Policy", email: "policy@example.com", password };
  const previous = process.env.ACCESS_TOKEN_SECONDS;
  process.env.ACCESS_TOKEN_SECONDS = "120";
  try {
    const { data } = await call("/register", null, account);
    const claims = jwt.decode(data.token);
    assert.equal(claims.exp - claims.iat, 120);
    const deadline = new Date(Date.now() + 30000);
    await User.updateOne({ _id: data._id }, { $set: { "sessions.0.until": deadline } });
    const result = await refresh(data.token);
    assert.equal(result.data.expiresAt, Math.floor(deadline.getTime() / 1000) * 1000);
  } finally {
    if (previous === undefined) delete process.env.ACCESS_TOKEN_SECONDS;
    else process.env.ACCESS_TOKEN_SECONDS = previous;
  }
});
