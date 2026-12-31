// Adds tonight's cheapest one-way price per destination to summaries/history.json, using the
// website's own pricing code so the numbers match the Today tab. Called by build_summaries.py.
//   {"nights":{"2026-12-31":{"KUL":[61,"MYY"], ...}}}   price in BND, start city
const fs = require("node:fs"), path = require("node:path");
const FC = require("./public/core.js");
const dir = process.argv[2] || path.join(__dirname, "..", "summaries");
const file = process.argv[3] || path.join(dir, "history.json");
const doc = JSON.parse(fs.readFileSync(path.join(dir, "app.json"), "utf8"));
const db = FC.parse(doc, FC.dayNum(doc.built));
if (db.newest !== db.today) { console.log("history: no fares from " + doc.built + ", nothing added"); process.exit(0); }
const h = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { nights: {} };
const row = {};
FC.board(FC.currentOnly(db)).forEach(x => { row[x.c] = [x.t.total, x.t.start]; });
h.nights[doc.built] = row;
const nights = {}; Object.keys(h.nights).sort().forEach(k => { nights[k] = h.nights[k]; });
fs.writeFileSync(file, JSON.stringify({ nights }));
console.log("history: " + doc.built + ", " + Object.keys(row).length + " destinations, " + Object.keys(nights).length + " nights");
