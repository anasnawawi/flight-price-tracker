import { findPaths, legsOf } from "./graph";
import { legPriceNear, legFloor } from "./fare";

// Prices every way to get from `from` to `to`, for one specific travel date, by summing the
// per-leg price of each flight on the path. A path with more than one leg is a self-transfer:
// the traveller books, checks in and clears each leg themselves, so its total is two (or three)
// separately-tracked one-way fares added together -- NOT a single connecting-flight ticket, and
// usually cheaper than one. Flag that on every such result so the UI can say so, per this repo's
// own README: "Show it as two single fares, not a round-trip ticket."
export function priceItinerariesForDate(from, to, isoDate) {
  const paths = findPaths(from, to);
  const priced = [];
  for (const path of paths) {
    const legs = legsOf(path);
    const legPrices = [];
    let total = 0;
    let ok = true;
    for (const [o, d] of legs) {
      const p = legPriceNear(o, d, isoDate);
      if (!p) { ok = false; break; }
      legPrices.push({ from: o, to: d, ...p });
      total += p.price;
    }
    if (!ok) continue;
    priced.push({
      path,
      legs: legPrices,
      total: Math.round(total),
      multiLeg: legs.length > 1,
      approximate: legPrices.some((l) => l.source !== "date"),
    });
  }
  priced.sort((a, b) => a.total - b.total);
  return priced;
}

// A round trip built from two independently-chosen one-way dates. Always two single fares
// added together, per this repo's README -- never shown or priced as one bundled ticket.
export function priceRoundTrip(from, to, outIso, backIso) {
  const out = priceItinerariesForDate(from, to, outIso);
  const back = priceItinerariesForDate(to, from, backIso);
  if (!out.length || !back.length) return null;
  return {
    out: out[0],
    back: back[0],
    total: out[0].total + back[0].total,
  };
}

// Rough "from" price for browsing destinations before any date is picked: the floor price of
// each leg on the cheapest-hop-count path, added together. Not date-aligned -- the cheapest
// day for each leg may not be the same day -- so it is always a lower bound, never a quote.
export function floorPriceTo(from, to) {
  const paths = findPaths(from, to);
  if (!paths.length) return null;
  let best = null;
  for (const path of paths) {
    const legs = [];
    let total = 0;
    let ok = true;
    for (let i = 0; i < path.length - 1; i++) {
      const f = legFloor(path[i], path[i + 1]);
      if (!f) { ok = false; break; }
      legs.push(f);
      total += f.price;
    }
    if (!ok) continue;
    const cand = { path, total: Math.round(total), multiLeg: legs.length > 1 };
    if (!best || cand.total < best.total) best = cand;
  }
  return best;
}
