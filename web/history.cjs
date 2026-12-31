// Also keeps summaries/buy.json: the cheapest price per destination for each TRAVEL month, night by night.
//   {"since":"2026-12-24","dest":{"TYO":{"2027-11":{"n":30,"t":38,"last":37,"h":[[0,310],[12,null],[13,295]]}}}}
//   t = nights with a price, n = those from 1 Jan 2027 (all searched the same way), last = newest night,
//   h = [nights after "since", price], one entry each time the price changed; null = no fare that night.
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
const buy = fs.existsSync(buyFile) ? JSON.parse(fs.readFileSync(buyFile, "utf8")) : { since: doc.built, dest: {} };
const off = db.today - FC.dayNum(buy.since);
if (off >= 0) {
  const cur = FC.currentOnly(db); let series = 0;
  new Set([...Object.keys(row), ...Object.keys(buy.dest)]).forEach(c => {
    const d = buy.dest[c] = buy.dest[c] || {}, best = {};
    FC.months(cur, FC.STARTS, c).forEach(m => { if (m.best) best[m.key] = m.best.total; });
    new Set([...Object.keys(best), ...Object.keys(d)]).forEach(k => {
      const price = best[k] === undefined ? null : best[k];
      const s = d[k] = d[k] || { n: 0, t: 0, last: -1, h: [] };
      if (off < s.last) return;                       // never rewrite an older night
      const tail = () => s.h.length ? s.h[s.h.length - 1] : [-1, null], one = doc.built >= FC.METHOD ? 1 : 0;
      if (off === s.last) { s.t--; s.n -= one; if (tail()[0] === off) s.h.pop(); }   // same night again: replace it
      if (s.last >= 0 && off > s.last + 1 && tail()[1] !== null) s.h.push([s.last + 1, null]);   // a night the job missed
      if (price !== null) { s.t++; s.n += one; s.last = off; series++; }
      else if (off === s.last) s.last = off - 1;
      if (tail()[1] !== price) s.h.push([off, price]);
    });
    const now = doc.built.slice(0, 7);                // drop travel months flown over a year ago
    Object.keys(d).forEach(k => { if (+k.slice(0, 4) * 12 + +k.slice(5) < +now.slice(0, 4) * 12 + +now.slice(5) - 13) delete d[k]; });
  });
  console.log("buy: " + series + " destination months");
}
fs.writeFileSync(buyFile, JSON.stringify(buy));
