import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import https from "node:https";
import { checkRelease } from "../config/release.js";
import { createApp } from "../app.js";

test("release rejects mixed targets, examples, seed and mismatched origins", () => {
  const env = { NODE_ENV: "production", APP_ENV: "staging", MONGO_URI: "mongodb://db/techlines_staging",
    PAYPAL_CLIENT_ID: "qa", PAYPAL_CLIENT_SECRET: "qa", PAYPAL_MERCHANT_ID: "qa",
    TOKEN_SECRET: randomBytes(32).toString("hex"), CORS_ORIGIN: "https://shop.test", APP_BASE_URL: "https://shop.test" };
  checkRelease(env);
  for (const change of [{ APP_ENV: "production" }, { MONGO_URI: "mongodb://db/techlines_production" },
    { SEED_ADMIN_PASSWORD: "x" }, { TOKEN_SECRET: "replace-with-a-long-random-development-secret" },
    { APP_BASE_URL: "http://localhost" }, { ORDER_EMAIL_MODE: "live" }]) assert.throws(() => checkRelease({ ...env, ...change }));
  const seed = spawnSync(process.execPath, ["server/scripts/seed.js"], { env: { ...process.env, ...env }, encoding: "utf8" });
  assert.match(seed.stderr, /Development seed disabled/);
});

test("HTTPS edge contract, certificate reload and independent client limits", async t => {
  const root = mkdtempSync(join(tmpdir(), "shop-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  writeFileSync(join(root, "index.html"), "<head></head><body>store</body>");
  const issue = () => {
    const result = spawnSync("openssl", ["req", "-x509", "-nodes", "-newkey", "rsa:2048", "-days", "1",
      "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", "key", "-out", "cert"], { cwd: root });
    assert.equal(result.status, 0);
    return { key: readFileSync(join(root, "key")), cert: readFileSync(join(root, "cert")) };
  };
  process.env.TRUST_EDGE = "true";
  process.env.CORS_ORIGIN = "https://shop.test";
  const app = createApp({ storefrontDirectory: root });
  let tls = issue();
  const server = https.createServer(tls, app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  function probe(path, ip = "192.0.2.1") {
    return new Promise((resolve, reject) => {
      https.get({ hostname: "127.0.0.1", port: server.address().port, path, ca: tls.cert, agent: false,
        headers: { origin: process.env.CORS_ORIGIN, "x-forwarded-for": ip } }, response => {
        response.resume();
        resolve(response);
      }).on("error", reject);
    });
  }
  const spa = await probe("/checkout");
  assert.equal(spa.statusCode, 200);
  assert.match(spa.headers["content-security-policy"], /frame-src .*paypal/);
  tls = issue();
  server.setSecureContext(tls);
  const api = await probe("/api/unknown");
  assert.equal(api.statusCode, 404);
  assert.equal(api.headers["access-control-allow-origin"], process.env.CORS_ORIGIN);
  for (let i = 0; i < 20; i++) assert.notEqual((await probe("/api/users/login")).statusCode, 429);
  assert.equal((await probe("/api/users/login")).statusCode, 429);
  assert.notEqual((await probe("/api/users/login", "192.0.2.2")).statusCode, 429);
});

test("bootstrap cannot promote existing accounts and does not create samples", async t => {
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  const { default: mongoose } = await import("mongoose");
  const { provision } = await import("../scripts/provision-admin.js");
  const { default: User } = await import("../models/User.js");
  const mongo = await MongoMemoryServer.create({ binary: { downloadDir: join(process.cwd(), ".test-artifacts/mongodb") } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  await User.create({ email: "buyer@example.com", name: "Buyer", password: "example" });
  await assert.rejects(provision("buyer@example.com"));
  await provision("admin@example.com");
  assert.equal(await User.countDocuments({ isAdmin: true }), 1);
  assert.equal((await User.findOne({ email: "buyer@example.com" })).isAdmin, false);
  assert.equal(await mongoose.connection.collection("products").countDocuments(), 0);
});
