import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32(bytes) {
  let bits = 0, value = 0, text = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      text += alphabet[(value >>> bits) & 31];
    }
  }
  if (bits) text += alphabet[(value << (5 - bits)) & 31];
  return text;
}

function key() {
  const value = process.env.MFA_KEY;
  if (!/^[0-9a-f]{64}$/i.test(value || "") || value === process.env.TOKEN_SECRET) {
    throw new Error("A separate 32-byte MFA key is required");
  }
  return Buffer.from(value, "hex");
}

export function sealFactor(id, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(String(id)));
  const encrypted = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function openFactor(id, sealed) {
  const bytes = Buffer.from(sealed, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(String(id)));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
}

// RFC 6238, 30-second steps and six digits. The caller must consume the step atomically.
export function matchStep(secret, code, now = Date.now()) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (step < 0) continue;
    const bytes = Buffer.alloc(8);
    bytes.writeBigUInt64BE(BigInt(step));
    const hash = createHmac("sha1", secret).update(bytes).digest();
    const number = (hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1000000;
    if (timingSafeEqual(Buffer.from(String(number).padStart(6, "0")), Buffer.from(code))) return step;
  }
  return null;
}
