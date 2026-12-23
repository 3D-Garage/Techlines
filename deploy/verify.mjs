import { connect } from "node:tls";
import { once } from "node:events";
import assert from "node:assert/strict";

const origin = process.env.APP_BASE_URL;
assert.ok(new URL(origin).origin === origin && origin.startsWith("https://"));
const url = new URL(origin);
const tls = connect({ host: url.hostname, port: url.port || 443, servername: url.hostname, timeout: 8000 });
tls.on("timeout", () => tls.destroy(new Error("TLS timeout")));
await once(tls, "secureConnect");
const cert = tls.getPeerCertificate();
tls.end();
assert.ok(Date.parse(cert.valid_to) - Date.now() > 14 * 86400000);
console.log("PASS TLS >14 days", cert.serialNumber);
for (const [path, status] of [["/health/live", 200], ["/health/ready", 200], ["/checkout", 200], ["/api/release-probe", 404]]) {
  const r = await fetch(origin + path, { redirect: "error", headers: { Origin: origin }, signal: AbortSignal.timeout(8000) });
  assert.equal(r.status, status);
  if (path === "/checkout") {
    assert.match(r.headers.get("content-security-policy"), /frame-src .*paypal/);
    assert.ok((await r.text()).includes('id="root"'));
  } else {
    assert.match(r.headers.get("content-type"), /application\/json/);
    if (path.startsWith("/api")) assert.equal(r.headers.get("access-control-allow-origin"), origin);
  }
  console.log("PASS", path, status);
}
