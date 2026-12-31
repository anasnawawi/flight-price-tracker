// Also keeps summaries/buy.json: the cheapest price per destination for each TRAVEL month, night by night.
//   {"since":"2027-01-01","dest":{"TYO":{"2027-11":{"n":30,"last":29,"h":[[0,310],[12,295]]}}}}
//   n = nights recorded, h = [nights after "since", price], one entry each time the price changed.
//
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

// ---- price record per travel month
const buyFile = path.join(path.dirname(file), "buy.json");
const buy = fs.existsSync(buyFile) ? JSON.parse(fs.readFileSync(buyFile, "utf8")) : { since: "2027-01-01", dest: {} };
const off = db.today - FC.dayNum(buy.since);
if (off >= 0) {
  const cur = FC.currentOnly(db); let series = 0;
  Object.keys(row).forEach(c => {
    const d = buy.dest[c] = buy.dest[c] || {};
    FC.months(cur, FC.STARTS, c).forEach(m => {
      if (!m.best) return;
      const s = d[m.key] = d[m.key] || { n: 0, last: -1, h: [] }; series++;
      if (off < s.last) return;                       // never rewrite an older night
      if (off === s.last) { if (s.h.length && s.h[s.h.length - 1][0] === off) s.h.pop(); } else s.n++;
      s.last = off;
      if (!s.h.length || s.h[s.h.length - 1][1] !== m.best.total) s.h.push([off, m.best.total]);
    });
    const now = doc.built.slice(0, 7);                // drop travel months flown over a year ago
    Object.keys(d).forEach(k => { if (+k.slice(0, 4) * 12 + +k.slice(5) < +now.slice(0, 4) * 12 + +now.slice(5) - 13) delete d[k]; });
  });
  console.log("buy: " + series + " destination months");
}
fs.writeFileSync(buyFile, JSON.stringify(buy));
