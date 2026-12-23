import { loadRoutes, trackedPairs } from "./data";

// Builds a directed adjacency list of every origin -> [destinations] this repo actually has
// fare data for (routes.csv lists every route it is configured to search; many have not
// produced a priced summary file yet, so those are left out of the graph).
let _adj = null;
export function buildGraph() {
  if (_adj) return _adj;
  const pairs = trackedPairs();
  const adj = new Map();
  for (const r of loadRoutes()) {
    const key = `${r.origin}-${r.destination}`;
    if (!pairs.has(key)) continue;
    if (!adj.has(r.origin)) adj.set(r.origin, []);
    adj.get(r.origin).push(r.destination);
  }
  _adj = adj;
  return adj;
}

export function neighbors(code) {
  return buildGraph().get(code) || [];
}

export function airportMeta() {
  const meta = new Map();
  for (const r of loadRoutes()) {
    if (!meta.has(r.origin)) meta.set(r.origin, r.origin_name);
    if (!meta.has(r.destination)) meta.set(r.destination, r.destination_name);
  }
  return meta;
}

const MAX_LEGS = 3;

// Every simple (no repeated airport) path from `from` to `to`, up to MAX_LEGS legs,
// as an array of airport codes, e.g. ["BWN","KUL","HKT"]. Mirrors Fare Check's old
// walk()/step() path enumeration, but over this repo's real route network instead of
// an arbitrary CSV of legs.
export function findPaths(from, to) {
  const results = [];
  function walk(current, visited, chain) {
    if (chain.length > 1 && current === to) {
      results.push(chain.slice());
      return;
    }
    if (chain.length - 1 >= MAX_LEGS) return;
    for (const next of neighbors(current)) {
      if (visited.has(next)) continue;
      if (next !== to && chain.length - 1 >= MAX_LEGS - 1) continue;
      visited.add(next);
      chain.push(next);
      walk(next, visited, chain);
      chain.pop();
      visited.delete(next);
    }
  }
  walk(from, new Set([from]), [from]);
  // Direct first, then shortest-hop-count first.
  results.sort((a, b) => a.length - b.length);
  return results;
}

export function legsOf(path) {
  const legs = [];
  for (let i = 0; i < path.length - 1; i++) legs.push([path[i], path[i + 1]]);
  return legs;
}
