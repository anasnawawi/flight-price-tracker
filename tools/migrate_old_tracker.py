#!/usr/bin/env python3
"""One-off: move the old Google Drive tracker's daily sheets ("Flight prices YYYY-MM-DD (part N)",
exported as CSV) into data/fares-YYYY-MM.csv in the new format.

  python tools/migrate_old_tracker.py OLD_CSV_DIR [data] [legacy]

Kept: nonstop fares (stops 0, or "0?" = probably nonstop, marked in note) with a real price and a
sensible date. Both one-ways and round trips are kept, with the old route type.
Left out (written to legacy/old-rows-left-out.csv with the reason):
  * connecting itineraries (old "ITIN" rows and any fare with 1+ stops): the new tracker is nonstop only;
  * fares departing before the night they were seen, or a round trip returning before it departs;
  * old Trip.com fares more than 240 days ahead (the old tracker's own rule: mis-dated page reads);
  * rows with no usable price; exact duplicates within one night.
Quality:
  * legacy             normal old-tracker night;
  * legacy_stored_copy from 2026-12-08 on, the old run log says most pages were stored copies, not
    live pages, so the night is not when the fare was really seen. build_summaries skips these
    unless --include-suspect.
"""
import csv, datetime as dt, glob, os, re, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from fetch_fares import FIELDS  # noqa: E402

STORED_COPY_FROM = "2026-12-08"
TRIP_MAX_LEAD = 240
SRC = {"Trip": "old-tracker/trip.com", "Sky": "old-tracker/skyscanner-month"}


def main(old_dir, data="data", legacy="legacy"):
    routes = {}
    with open("routes.csv", newline="") as f:
        for r in csv.DictReader(f):
            routes[(r["origin"], r["destination"])] = r["fare_type"]
    rows, left, why = [], [], Counter()
    seen = set()
    files = sorted(glob.glob(os.path.join(old_dir, "*.csv")))
    total = 0
    for p in files:
        with open(p, newline="") as f:
            for r in csv.DictReader(f):
                total += 1
                reason = None
                stops = (r.get("stops") or "").strip()
                m = re.match(r"^\s*([\d.,]+)\s*([A-Z]{3})\s*$", r.get("orig_price") or "")
                try:
                    price = float(r["price_BND"])
                except (TypeError, ValueError):
                    price = 0
                run, dep, ret = r["run_date"], r["depart"], (r.get("return") or "")
                lead = int(r["lead_days"]) if (r.get("lead_days") or "").lstrip("-").isdigit() else None
                if r["type"] == "ITIN":
                    reason = "connecting itinerary (new tracker is nonstop only)"
                elif stops not in ("0", "0?"):
                    reason = f"{stops or 'unknown'} stop(s) (new tracker is nonstop only)"
                elif price <= 1 or not m:
                    reason = "no usable price"
                elif not dep or dep < run:
                    reason = "departs before the night it was seen"
                elif ret and ret < dep:
                    reason = "round trip returns before it departs"
                elif r["src"] == "Trip" and lead is not None and lead > TRIP_MAX_LEAD:
                    reason = "more than 240 days ahead on Trip.com (mis-dated page read)"
                if not reason:
                    k = (run, r["src"], r["origin"], r["destination"], r["trip"], dep, ret, r.get("airline"), price)
                    if k in seen:
                        reason = "duplicate within the same night"
                    seen.add(k)
                if reason:
                    why[reason] += 1
                    left.append({**r, "reason": reason})
                    continue
                o, d = r["origin"], r["destination"]
                ftype = routes.get((o, d)) or (r["type"] if r["type"] != "LEG" else "OTHER")
                notes = []
                if stops == "0?":
                    notes.append("probably nonstop (old tracker could not confirm)")
                if r["src"] == "Sky":
                    notes.append("cheapest day of the month from a Skyscanner route page")
                if (o, d) not in routes:
                    notes.append("route not in routes.csv")
                orig, cur = float(m.group(1).replace(",", "")), m.group(2)
                rows.append({
                    "search_date": run, "search_time_utc": "", "job": "migrated", "source": SRC.get(r["src"], r["src"]),
                    "quality": "legacy_stored_copy" if run >= STORED_COPY_FROM else "legacy",
                    "fare_type": ftype, "origin": o, "destination": d, "trip": r["trip"], "depart_date": dep,
                    "return_date": ret, "stay_days": r.get("stay_days", ""),
                    "days_before": lead if lead is not None else (dt.date.fromisoformat(dep) - dt.date.fromisoformat(run)).days,
                    "price_bnd": round(price, 2), "price_orig": orig, "currency": cur,
                    "fx_bnd_per_unit": round(price / orig, 6) if orig else "",
                    "airline": r.get("airline", ""), "stops": 0, "note": "; ".join(notes),
                })
    by_month = Counter()
    os.makedirs(data, exist_ok=True)
    out = {}
    for r in sorted(rows, key=lambda r: (r["search_date"], r["origin"], r["destination"], r["trip"], r["depart_date"])):
        out.setdefault(r["search_date"][:7], []).append(r)
    for month, rs in out.items():
        with open(os.path.join(data, f"fares-{month}.csv"), "w", newline="") as f:
            w = csv.DictWriter(f, FIELDS)
            w.writeheader()
            w.writerows(rs)
        by_month[month] = len(rs)
    os.makedirs(legacy, exist_ok=True)
    cols = ["reason", "run_date", "type", "src", "origin", "destination", "trip", "depart", "return", "stay_days",
            "lead_days", "airline", "stops", "layovers", "price_BND", "orig_price"]
    with open(os.path.join(legacy, "old-rows-left-out.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(left)
    q = Counter(r["quality"] for r in rows)
    t = Counter(r["trip"] for r in rows)
    print(f"files {len(files)}  old rows {total}  moved {len(rows)}  left out {len(left)}")
    print("moved by month", dict(by_month))
    print("moved by quality", dict(q), "by trip", dict(t))
    print("moved by type", dict(Counter(r['fare_type'] for r in rows)))
    print("left out", dict(why))
    print("routes in data not in routes.csv", len({(r['origin'], r['destination']) for r in rows if 'route not in routes.csv' in r['note']}))


if __name__ == "__main__":
    main(*sys.argv[1:])
