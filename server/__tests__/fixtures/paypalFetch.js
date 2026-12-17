// Exercise the real REST adapter without allowing arbitrary hosts in runtime configuration.
export function fixtureFetch(port) {
  if (!/^\d+$/.test(String(port))) throw new Error("Missing local PayPal fixture port");
  const original = globalThis.fetch;
  return (url, options) => {
    const target = new URL(url);
    if (target.origin === "https://api-m.sandbox.paypal.com") {
      return original(`http://127.0.0.1:${port}${target.pathname}${target.search}`, options);
    }
    if (target.hostname !== "127.0.0.1") throw new Error("Unexpected external request in payment test");
    return original(url, options);
  };
}
