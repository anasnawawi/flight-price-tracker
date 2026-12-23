import { loadRouteFile, loadIndex } from "./data";

let _nameMap = null;
export function destinationDisplayName(code) {
  if (!_nameMap) {
    _nameMap = new Map();
    for (const r of loadIndex().routes) {
      if (!_nameMap.has(r.origin)) _nameMap.set(r.origin, r.origin);
      if (!_nameMap.has(r.destination)) _nameMap.set(r.destination, r.destination_name);
    }
  }
  return _nameMap.get(code) || code;
}

const DAY_MS = 86400000;
function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
}

// The cheapest *tracked* fare for a single leg, overall (any date), used for the "from" price
// shown while browsing destinations before a traveller has picked exact dates.
export function legFloor(origin, destination) {
  const doc = loadRouteFile(origin, destination);
  if (!doc || !doc.one_way) return null;
  let best = null;
  for (const [date, rec] of Object.entries(doc.one_way)) {
    if (!best || rec.price < best.price) best = { date, ...rec };
  }
  return best ? { price: best.price, date: best.date, destination_name: doc.destination_name } : null;
}

// The price for one leg on (or near) one specific travel date.
//   source "date"    - that exact date was tracked
//   source "nearest" - no price for that date; the closest tracked date within 5 days was used
//   source "low"     - nothing near that date; the lowest-ever-tracked fare for this leg was used
export function legPriceNear(origin, destination, isoDate) {
  const doc = loadRouteFile(origin, destination);
  if (!doc || !doc.one_way || Object.keys(doc.one_way).length === 0) return null;
  const exact = doc.one_way[isoDate];
  if (exact) return { price: exact.price, source: "date", date: isoDate, seen: exact.seen };

  let nearest = null;
  for (const [date, rec] of Object.entries(doc.one_way)) {
    const d = Math.abs(daysBetween(isoDate, date));
    if (d <= 5 && (!nearest || d < nearest.d)) nearest = { d, date, rec };
  }
  if (nearest) {
    return { price: nearest.rec.price, source: "nearest", date: nearest.date, offsetDays: nearest.d, seen: nearest.rec.seen };
  }

  let low = null;
  for (const [date, rec] of Object.entries(doc.one_way)) {
    if (!low || rec.price < low.price) low = { price: rec.price, date };
  }
  return low ? { price: low.price, source: "low", date: low.date } : null;
}

export function destinationName(origin, destination) {
  const doc = loadRouteFile(origin, destination);
  return doc ? doc.destination_name : destination;
}
