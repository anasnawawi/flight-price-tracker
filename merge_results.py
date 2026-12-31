#!/usr/bin/env python3
"""Merge tonight's job outputs (out/**) into the monthly archive files in data/.

  data/fares-YYYY-MM-DD.csv  search nights 01-10, 11-20 and 21-end (DD = 01, 11, 21), all jobs together.
                             Smaller files stay well under GitHub's 100 MB limit. Files up to 2026-12
                             are one per month (fares-YYYY-MM.csv).
  data/fx/fx-YYYY-MM.csv   tonight's exchange rates (one copy, even if several jobs saved them)
  data/logs/YYYY-MM-DD.log the jobs' logs

Safe to run more than once: rows already in the archive are not added again.
"""
import csv, glob, os, sys
from fetch_fares import FIELDS

src_dir = sys.argv[1] if len(sys.argv) > 1 else "out"
data = sys.argv[2] if len(sys.argv) > 2 else "data"


def key(r):
    return tuple(r.get(k, "") for k in ("search_date", "source", "origin", "destination", "trip",
                                         "depart_date", "return_date", "price_bnd", "airline"))


def part(day):
    month = day[:7]
    return month if month <= "2026-12" else f"{month}-{('01', '11', '21')[min(2, (int(day[8:]) - 1) // 10)]}"


def append_unique(path, fields, rows, keyf):
    seen = set()
    if os.path.exists(path):
        with open(path, newline="") as f:
            seen = {keyf(r) for r in csv.DictReader(f)}
    new = [r for r in rows if keyf(r) not in seen]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    first = not os.path.exists(path)
    with open(path, "a", newline="") as f:
        w = csv.DictWriter(f, fields, extrasaction="ignore")
        if first:
            w.writeheader()
        w.writerows(new)
    return len(new)


fares, rates = {}, {}
for p in glob.glob(os.path.join(src_dir, "**", "*.csv"), recursive=True):
    with open(p, newline="") as f:
        rows = list(csv.DictReader(f))
    if os.path.basename(p).startswith("fx-"):
        for r in rows:
            rates.setdefault(r["date"][:7], {})[(r["date"], r["currency"])] = r
    else:
        for r in rows:
            fares.setdefault(part(r["search_date"]), []).append(r)

added = 0
for month, rows in sorted(fares.items()):
    added += append_unique(os.path.join(data, f"fares-{month}.csv"), FIELDS, rows, key)
for month, rs in sorted(rates.items()):
    append_unique(os.path.join(data, "fx", f"fx-{month}.csv"), ["date", "currency", "bnd_per_unit", "source"],
                  list(rs.values()), lambda r: (r["date"], r["currency"]))
for p in glob.glob(os.path.join(src_dir, "**", "*.log"), recursive=True):
    os.makedirs(os.path.join(data, "logs"), exist_ok=True)
    with open(p) as f, open(os.path.join(data, "logs", os.path.basename(p)), "w") as out:
        out.write(f.read())  # one log per job and night, replaced if merged again
print(f"merged {added} new fare rows")
