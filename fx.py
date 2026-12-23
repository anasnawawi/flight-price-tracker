"""Tonight's exchange rates into BND, with one request a night.

BND is pegged 1:1 to SGD, so rates are fetched with SGD as the base and used as BND.
Tries two free, keyless sources in turn. Rates are saved to data/fx/fx-YYYY-MM.csv so every
fare row can be traced back to the rate that priced it.
"""
import csv, datetime as dt, glob, json, os, urllib.request

SOURCES = [
    ("open.er-api.com", "https://open.er-api.com/v6/latest/SGD", lambda j: j["rates"]),
    ("frankfurter.app", "https://api.frankfurter.app/latest?from=SGD", lambda j: {**j["rates"], "SGD": 1.0}),
]


def fixed_rates():
    """FX_FIXED="USD=1.30,MYR=0.311" sets rates by hand (for tests, or if every source is down)."""
    spec = os.environ.get("FX_FIXED", "")
    if not spec:
        return None
    rates = {k.strip().upper(): float(v) for k, v in (x.split("=") for x in spec.split(",") if "=" in x)}
    rates["SGD"] = rates["BND"] = 1.0
    return rates


def previous_rates(data_dir="data"):
    """The most recent rates saved in data/fx, used only when no source answers tonight."""
    paths = sorted(glob.glob(os.path.join(data_dir, "fx", "fx-*.csv")))
    if not paths:
        return None, None
    with open(paths[-1], newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        return None, None
    last = max(r["date"] for r in rows)
    return {r["currency"]: float(r["bnd_per_unit"]) for r in rows if r["date"] == last}, last


def fetch_rates(timeout=20, data_dir="data"):
    """Return ({currency: BND per 1 unit}, source_name)."""
    fixed = fixed_rates()
    if fixed:
        return fixed, "FX_FIXED"
    last = None
    for name, url, pick in SOURCES:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "fare-tracker"}),
                                        timeout=timeout) as r:
                per_sgd = pick(json.load(r))           # 1 SGD = x units of currency
            rates = {c: 1.0 / v for c, v in per_sgd.items() if v}
            rates["SGD"] = rates["BND"] = 1.0
            return rates, name
        except Exception as e:                          # try the next source
            last = e
    prev, day = previous_rates(data_dir)
    if prev:
        return prev, f"previous rates from {day} (no source answered: {last})"
    raise RuntimeError(f"no exchange rate source answered: {last}")


def save_rates(rates, source, run_date, data_dir="data"):
    os.makedirs(os.path.join(data_dir, "fx"), exist_ok=True)
    path = os.path.join(data_dir, "fx", f"fx-{run_date[:7]}.csv")
    new = not os.path.exists(path)
    with open(path, "a", newline="") as f:
        w = csv.writer(f)
        if new:
            w.writerow(["date", "currency", "bnd_per_unit", "source"])
        for c in sorted(rates):
            w.writerow([run_date, c, f"{rates[c]:.6f}", source])
    return path


if __name__ == "__main__":
    r, s = fetch_rates()
    print(s, {k: round(r[k], 4) for k in ("USD", "MYR", "EUR", "CNY", "JPY") if k in r})
