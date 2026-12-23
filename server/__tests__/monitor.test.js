import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probe } from "../../monitoring/probe.mjs";
import { mountOperations, storageSignals } from "../services/operations.js";

test("backup freshness and both disk thresholds", () => {
  const now = Date.now();
  const disk = { blocks: 1e7, bavail: 3e6, bsize: 4096 };
  assert.deepEqual(storageSignals(disk, now, now), { disk: false, backup: false });
  assert.equal(storageSignals(disk, now - 27 * 3600000, now).backup, true);
  assert.equal(storageSignals({ ...disk, bavail: 9e5 }, now, now).disk, true);
  assert.equal(storageSignals({ ...disk, blocks: 5e5, bavail: 2e5 }, now, now).disk, true);
});

test("private probe sends only fixed alert codes, retries, deduplicates and recovers", async t => {
  const dir = await mkdtemp(join(tmpdir(), "monitor-"));
  const app = express();
  const token = "x".repeat(36);
  const notices = [];
  let failing = true;
  let reject = true;
  app.use(express.json());
  mountOperations(app, async () => ({ worker: failing, database: false, smtp: failing, review: failing,
    backup: false, processing: false, disk: false, sensitive: "private@example.org" }), token);
  app.get("/health/live", (_, res) => res.json({ live: true }));
  app.get("/health/ready", (_, res) => res.json({ ready: !failing }));
  app.get("/test", (_, res) => res.sendStatus(500));
  app.post("/sink", (req, res) => {
    if (reject) return res.sendStatus(400);
    notices.push(req.body.content);
    res.sendStatus(204);
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });
  const origin = "http://127.0.0.1:" + server.address().port;
  const env = { MONITOR_TOKEN: token, APP_ENV: "staging", SHOP_ORIGIN: origin,
    ALERT_WEBHOOK: origin + "/sink", MONITOR_STATE: join(dir, "state") };
  assert.equal((await fetch(origin + "/health/operations")).status, 404);
  await assert.rejects(probe(env));
  reject = false;
  await probe(env);
  await probe(env);
  assert.equal(notices.length, 1);
  failing = false;
  await probe(env);
  for (const code of ["ready", "worker", "smtp", "review"]) {
    assert.ok(notices[0].includes("ALERT · " + code));
    assert.ok(notices[1].includes("RECOVERY · " + code));
  }
  await fetch(origin + "/test");
  await probe(env);
  assert.equal(notices[2], "staging · ALERT · http5xx");
  assert.doesNotMatch(notices.join(""), /private|@|xxx/);
});
