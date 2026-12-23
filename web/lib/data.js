// Loads the repo's own data: routes.csv (the network) and summaries/*.json (the fares).
// This file lives in web/lib/, the data lives one level up at repo root, so every path here
// is relative to that. Because the nightly GitHub Action commits straight to this repo and
// Vercel rebuilds on every push to main, reading these files at build time is enough to stay
// current -- no separate fetch-from-GitHub step is needed.
import fs from "fs";
import path from "path";

const ROOT = path.join(process.cwd(), "..");
const ROUTES_CSV = path.join(ROOT, "routes.csv");
const SUMMARIES_DIR = path.join(ROOT, "summaries");

function parseCsv(text) {
  const lines = text.trim().split("\n");
  const cols = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const vals = line.split(",");
    const row = {};
    cols.forEach((c, i) => (row[c] = vals[i]));
    return row;
  });
}

let _routesCache = null;
export function loadRoutes() {
  if (_routesCache) return _routesCache;
  const rows = parseCsv(fs.readFileSync(ROUTES_CSV, "utf8"));
  _routesCache = rows;
  return rows;
}

let _indexCache = null;
export function loadIndex() {
  if (_indexCache) return _indexCache;
  const doc = JSON.parse(fs.readFileSync(path.join(SUMMARIES_DIR, "index.json"), "utf8"));
  _indexCache = doc;
  return doc;
}

const _routeFileCache = new Map();
export function loadRouteFile(origin, destination) {
  const key = `${origin}-${destination}`;
  if (_routeFileCache.has(key)) return _routeFileCache.get(key);
  const file = path.join(SUMMARIES_DIR, "routes", `${key}.json`);
  let doc = null;
  if (fs.existsSync(file)) {
    doc = JSON.parse(fs.readFileSync(file, "utf8"));
  }
  _routeFileCache.set(key, doc);
  return doc;
}

// Every route this repo tracks data for, keyed "ORIGIN-DEST", for fast existence checks.
let _pairSet = null;
export function trackedPairs() {
  if (_pairSet) return _pairSet;
  _pairSet = new Set(loadIndex().routes.map((r) => `${r.origin}-${r.destination}`));
  return _pairSet;
}
