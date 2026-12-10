const lockerTypes = new Set(["A-BOX", "Z-BOX"]);
const slug = /^[A-Za-z0-9_-]{1,48}$/;
const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
export class CustomQuoteError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new CustomQuoteError(status, message); };
export const whole = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const slots = (v) => Array.isArray(v) && v.length === 3 && v.every(n => whole(n, 1, 2000));
function time(s) {
  if (typeof s !== "string" || !iso.test(s)) throw Error("Érvénytelen díjtábla-időpont.");
  const t = Date.parse(s);
  if (!Number.isFinite(t) || new Date(t).toISOString().replace(".000Z", "Z") !== s) throw Error("Érvénytelen díjtábla-időpont.");
  return t;
}
export function readCustomFoxpostTariff(raw) {
  const value = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!value || typeof value.version !== "string" || !slug.test(value.version) ||
      value.currency !== "HUF" || !Array.isArray(value.rows) || !whole(value.rows.length, 1, 250)) throw Error("Érvénytelen FOXPOST díjtábla.");
  const rows = value.rows.map(row => {
    if (!row || typeof row.category !== "string" || !slug.test(row.category) ||
        !lockerTypes.has(row.lockerType) || row.method !== "locker" || !slots(row.maxMm) ||
        !whole(row.maxGrams, 1, 100000) || !whole(row.grossHuf, 0, 1000000) ||
        typeof row.rotate !== "boolean" || typeof row.source !== "string" ||
        !row.source.trim() || row.source.length > 200) throw Error("Érvénytelen FOXPOST díjtáblasor.");
    const start = time(row.validFrom), end = time(row.validUntil);
    if (start >= end) throw Error("Üres díjtábla-érvényesség.");
    return { category:row.category, lockerType:row.lockerType, maxMm:[...row.maxMm],
      maxGrams:row.maxGrams, grossHuf:row.grossHuf, rotate:row.rotate, start, end };
  });
  const buckets = new Map();
  for (const row of rows) {
    const key = row.lockerType + ":" + row.category;
    const peers = buckets.get(key) ?? [];
    if (peers.some(other => row.start < other.end && other.start < row.end)) throw Error("Átfedő FOXPOST díjtáblasorok.");
    buckets.set(key, [...peers, row]);
  }
  return {version:value.version, rows};
}
export function availableCustomTariffs(tariff, now) {
  return tariff?.rows.filter(r=>r.start <= now && now < r.end) ?? [];
}
export function estimateCustomFoxpost(tariff, input, now) {
  if (!tariff) fail(503, "Nincs jóváhagyott FOXPOST díjtábla.");
  if (!input || !whole(input.printingHuf, 1, 100000000) || !slots(input.mm) ||
      !whole(input.grams, 1, 100000) || !lockerTypes.has(input.lockerType) ||
      typeof input.category !== "string" || !slug.test(input.category)) fail(400, "Adj meg árat, csomagméretet, tömeget és méretkategóriát.");
  const row = availableCustomTariffs(tariff, now).find(r=>r.lockerType===input.lockerType && r.category===input.category);
  if (!row) fail(409, "Ehhez a kategóriához nincs érvényes szállítási díj.");
  const shape = values => row.rotate ? [...values].sort((a,b)=>a-b) : values;
  if (input.grams > row.maxGrams || shape(input.mm).some((n,i)=>n > shape(row.maxMm)[i])) fail(400, "A csomag nem fér bele a választott kategóriába.");
  return {currency:"HUF", printingHuf:input.printingHuf, shippingHuf:row.grossHuf,
    totalHuf:input.printingHuf + row.grossHuf, category:row.category, lockerType:row.lockerType,
    mm:[...input.mm], grams:input.grams, tariffVersion:tariff.version};
}
