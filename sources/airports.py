"""City code -> airport codes, read from routes.csv (origin_airports / destination_airports)."""
import csv, os

_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "routes.csv")
# city codes that are not airports themselves (an API that wants airports must not get these)
CITY_ONLY = {"SEL", "TYO", "OSA", "LON", "PAR", "ROM", "BJS", "SIA", "SPK", "JKT"}
_cache = None


def airports(code):
    global _cache
    if _cache is None:
        _cache = {}
        with open(_PATH, newline="") as f:
            for r in csv.DictReader(f):
                _cache[r["origin"]] = r["origin_airports"].split()
                _cache[r["destination"]] = r["destination_airports"].split()
    codes = [c for c in _cache.get(code, [code]) if c not in CITY_ONLY]
    return codes or [code]
