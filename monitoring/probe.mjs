import { readFile, writeFile, rename } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const codes = ["live", "ready", "telemetry", "database", "worker", "http5xx", "smtp", "disk", "backup", "review", "processing"];
function endpoint(value) {
  const url = new URL(value);
  if (url.username || url.password || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "127.0.0.1"))) throw new Error("Invalid endpoint");
  return url;
}

export async function probe(env) {
  const origin = endpoint(env.SHOP_ORIGIN).origin;
  const hook = endpoint(env.ALERT_WEBHOOK);
  const file = env.MONITOR_STATE;
  if (!file || !(env.MONITOR_TOKEN?.length >= 32) || !["staging", "production"].includes(env.APP_ENV)) throw new Error("Configuration");
  let previous = [];
  try { previous = JSON.parse(await readFile(file, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const get = async name => {
    try {
      const headers = name === "operations" ? { authorization: "Bearer " + env.MONITOR_TOKEN } : {};
      const response = await fetch(origin + "/health/" + name, { headers, signal: AbortSignal.timeout(6000), redirect: "error", cache: "no-store" });
      if (response.ok) return await response.json();
    } catch { /* No remote data in logs. */ }
    return null;
  };
  const [live, ready, ops] = await Promise.all(["live", "ready", "operations"].map(get));
  const signals = { live: live?.live !== true, ready: ready?.ready !== true, telemetry: false };
  for (const code of codes.slice(3)) {
    if (typeof ops?.[code] === "boolean") signals[code] = ops[code];
    else {
      signals[code] = previous.includes(code);
      signals.telemetry = true;
    }
  }
  const active = codes.filter(code => signals[code]);
  const changed = codes.filter(code => previous.includes(code) !== signals[code]);
  if (changed.length) {
    const content = changed.map(code => [env.APP_ENV, signals[code] ? "ALERT" : "RECOVERY", code].join(" · ")).join("\n");
    const response = await fetch(hook, { method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
      headers: { "content-type": "application/json" }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
    if (!response.ok) throw new Error("Webhook failed");
    await writeFile(file + ".tmp", JSON.stringify(active), { mode: 0o600 });
    await rename(file + ".tmp", file);
  }
  return active;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  probe(process.env).then(active => console.log("Active alerts:", active.length))
    .catch(() => { console.error("Monitor configuration, storage or delivery failure"); process.exitCode = 1; });
}
