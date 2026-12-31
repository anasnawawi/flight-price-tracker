#!/usr/bin/env python3
"""Build small per-route JSON files for the web app from the raw monthly CSVs.

  summaries/index.json                 list of routes with their cheapest upcoming one-way fare
  summaries/routes/BWN-TYO.json        one file per route (small enough for a phone browser)
  summaries/app.json                   every route in one compact file; the website (web/) reads this
  summaries/buy.json                   cheapest price per destination and travel month over time (same script)
  summaries/history.json               cheapest price per destination for each night (web/history.cjs adds a row)

Per route file:
  one_way["2027-03-14"] = {price, seen, first_seen, first_seen_days_before, low, low_seen, nights}
      price      cheapest one-way on the latest night that travel date was searched (BND)
      seen       that night
      first_seen "first seen by us": the earliest night the fare was at or below today's price
      low        lowest price ever seen for that travel date, and the night (low_seen)
      nights     how many nights that date was searched
      stops      0 = nonstop, 1 or 2 = one ticket with that many stops. A nonstop fare is used when it
                 costs at most 10% more than the cheapest ticket with stops.
  round_trip["2027-03-14+9"] = same fields, for real round-trip tickets (weekly long-haul job)
  buy_timing = for each "weeks before departure" bucket, how far above its own lowest price a
      travel date usually was, across all history (1.00 = at its lowest). The bucket with the
      smallest number is the usual best time to buy. Needs a few months of nights to mean much.

The app builds "round trip from two picked days" itself by adding an outbound and an inbound
one-way. Those must be shown as TWO SINGLE FARES, NOT A ROUND-TRIP TICKET.

Rows marked demo are always skipped. Old-tracker rows marked legacy_stored_copy (nights when the
old tracker read stored copies of pages, not live pages) are skipped unless --include-suspect.
"""
import argparse, csv, datetime as dt, glob, json, math, os, statistics, subprocess
from collections import defaultdict

BUCKETS = [(0, 14, "0-2 wk"), (15, 28, "2-4 wk"), (29, 56, "4-8 wk"), (57, 84, "8-12 wk"),
           (85, 112, "12-16 wk"), (113, 168, "16-24 wk"), (169, 10_000, "24+ wk")]


def bucket(days):
    for lo, hi, name in BUCKETS:
        if lo <= days <= hi:
            return name
    return None


# Fares are only compared night to night when both nights were searched the same way.
SAME_METHOD = ["2026-12-23", "2027-01-01"]   # Travelpayouts starts; more caches and tickets with stops added
LEAD = [(1, 7), (8, 14), (15, 30), (31, 60), (61, 150), (151, 330)]


def lead_curve(night_min):
    """How prices move as departure gets closer, over all routes: for each "days before departure"
    range, [from, to, average % change across the whole range, price pairs used].
    Each pair is the same route and travel date on two nights at most 10 days apart."""
    era = lambda n: sum(n >= s for s in SAME_METHOD)
    ord_ = lambda s: dt.date.fromisoformat(s).toordinal()
    tot = {b: [0.0, 0, 0] for b in LEAD}
    for (route, trip, dep), found in night_min.items():
        ns = sorted(found)
        if trip != "OW" or len(ns) < 2:
            continue
        for a, b in zip(ns, ns[1:]):
            gap, left = ord_(b) - ord_(a), ord_(dep) - ord_(b)
            if gap > 10 or not era(a) or era(a) != era(b):
                continue
            pa, pb = (min(v[0] for v in found[n].values()) for n in (a, b))
            for lo, hi in LEAD:
                if lo <= left <= hi:
                    t = tot[lo, hi]
                    t[0] += math.log(pb / pa); t[1] += gap; t[2] += 1
    return [[lo, hi, round(100 * (math.exp(t[0] / t[1] * (hi - lo + 1)) - 1), 1), t[2]]
            for (lo, hi), t in tot.items() if t[2] >= 500]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--out", default="summaries")
    ap.add_argument("--routes", default="routes.csv")
    ap.add_argument("--today", help="YYYY-MM-DD (default: today in Brunei)")
    ap.add_argument("--include-suspect", action="store_true")
    a = ap.parse_args()
    today = a.today or (dt.datetime.utcnow() + dt.timedelta(hours=8)).date().isoformat()
    skip = {"demo"} if a.include_suspect else {"demo", "legacy_stored_copy"}

    with open(a.routes, newline="") as f:
        routes = {(r["origin"], r["destination"]): r for r in csv.DictReader(f)}

    # nightly minimum per (route, trip key, search night)
    night_min = defaultdict(dict)
    for p in sorted(glob.glob(os.path.join(a.data, "fares-*.csv"))):
        with open(p, newline="") as f:
            for r in csv.DictReader(f):
                if r["quality"] in skip or (r["origin"], r["destination"]) not in routes:
                    continue
                try:
                    price = float(r["price_bnd"])
                except ValueError:
                    continue
                tk = r["depart_date"] if r["trip"] == "OW" else f'{r["depart_date"]}+{r["stay_days"]}'
                k = ((r["origin"], r["destination"]), r["trip"], tk)
                n = r["search_date"]
                stops = int(float(r["stops"])) if r["stops"].strip() else 0
                x = night_min[k].setdefault(n, {})
                kind = "stop" if stops else "non"
                if kind not in x or price < x[kind][0]:
                    x[kind] = (price, stops)

    per_route = defaultdict(lambda: {"one_way": {}, "round_trip": {}, "_ratios": defaultdict(list)})
    for (route, trip, tk), found in night_min.items():
        chosen = {n: x["non"] if "non" in x and ("stop" not in x or x["non"][0] <= 1.1 * x["stop"][0]) else x["stop"]
                  for n, x in found.items()}
        nights = {n: c[0] for n, c in chosen.items()}
        rd = per_route[route]
        dep = tk.split("+")[0]
        low = min(nights.values())
        # buy timing uses all history, including dates already flown
        if trip == "OW" and len(nights) >= 3:
            for n, p in nights.items():
                b = bucket((dt.date.fromisoformat(dep) - dt.date.fromisoformat(n)).days)
                if b:
                    rd["_ratios"][b].append(p / low)
        if dep < today:
            continue
        last = max(nights)
        price = nights[last]
        first = min(n for n, p in nights.items() if p <= price)
        rec = {"price": round(price), "seen": last, "first_seen": first,
               "first_seen_days_before": (dt.date.fromisoformat(dep) - dt.date.fromisoformat(first)).days,
               "low": round(low), "low_seen": min(n for n, p in nights.items() if p == low), "nights": len(nights), "stops": chosen[last][1]}
        rd["one_way" if trip == "OW" else "round_trip"][tk] = rec

    os.makedirs(os.path.join(a.out, "routes"), exist_ok=True)
    index = []
    app = {}
    day0 = dt.date.fromisoformat(today)
    off = lambda iso: (dt.date.fromisoformat(iso) - day0).days
    for route, rd in sorted(per_route.items()):
        meta = routes[route]
        timing = [{"bucket": name, "price_vs_lowest": round(statistics.median(rd["_ratios"][name]), 3),
                   "samples": len(rd["_ratios"][name])}
                  for _, _, name in BUCKETS if rd["_ratios"].get(name)]
        doc = {"origin": route[0], "destination": route[1], "origin_name": meta["origin_name"],
               "destination_name": meta["destination_name"], "region": meta["region"],
               "fare_type": meta["fare_type"], "long_haul": meta["long_haul"], "built": today,
               "currency": "BND", "one_way": dict(sorted(rd["one_way"].items())),
               "round_trip": dict(sorted(rd["round_trip"].items())), "buy_timing": timing,
               "note": "Two one-ways added together are two single fares, not a round-trip ticket."}
        with open(os.path.join(a.out, "routes", f"{route[0]}-{route[1]}.json"), "w") as f:
            json.dump(doc, f, separators=(",", ":"))
        # app.json rows: days from "built" to departure, [stay,] price, days from "built" to the night
        # it was seen (0 or negative), lowest ever seen, nights searched[, stops if any]
        tail = lambda r: [r["price"], off(r["seen"]), r["low"], r["nights"]] + ([r["stops"]] if r["stops"] else [])
        app[f"{route[0]}-{route[1]}"] = {
            "o": [[off(k)] + tail(r) for k, r in sorted(rd["one_way"].items())],
            "r": [[off(k.split("+")[0]), int(k.split("+")[1])] + tail(r)
                  for k, r in sorted(rd["round_trip"].items()) if k.split("+")[1].isdigit()],
            "t": [[t["bucket"], t["price_vs_lowest"], t["samples"]] for t in timing]}
        upcoming = rd["one_way"]
        cheapest = min(upcoming.items(), key=lambda kv: kv[1]["price"]) if upcoming else None
        index.append({"origin": route[0], "destination": route[1], "destination_name": meta["destination_name"],
                      "region": meta["region"], "fare_type": meta["fare_type"], "dates": len(upcoming),
                      "cheapest": cheapest[1]["price"] if cheapest else None,
                      "cheapest_date": cheapest[0] if cheapest else None})
    with open(os.path.join(a.out, "index.json"), "w") as f:
        json.dump({"built": today, "currency": "BND", "routes": index}, f, separators=(",", ":"))
    with open(os.path.join(a.out, "app.json"), "w") as f:
        json.dump({"built": today, "currency": "BND", "lead": lead_curve(night_min), "routes": app}, f, separators=(",", ":"))
    print(f"built {len(index)} route files in {a.out}/routes")
    # The nightly price record for the site's Charts tab. A failure here must never stop the fares being saved.
    try:
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web", "history.cjs")
        subprocess.run(["node", script, os.path.abspath(a.out)], check=True, timeout=120)
    except Exception as e:
        print(f"WARNING: history.json not updated: {e}")


if __name__ == "__main__":
    main()
