"""Travelpayouts (Aviasales Data API): nightly one-way fares, one request per route per month.

Needs the secret TRAVELPAYOUTS_TOKEN (Travelpayouts profile > API token).
Prices are CACHED from Aviasales users' searches in the last few days, not a live search, so every
row is marked quality=cached. A date with no recent search on that route returns nothing.
Each country's site ("market") has its own cache. With no market given, the origin's country is used;
`markets()` adds the destination's country and Russia, the source's largest cache.
Endpoint: /aviasales/v3/prices_for_dates with a whole month in departure_at, direct=true and
one_way=true (one cheapest ticket per date). Limit: 600 requests a minute.
Optional variables: TP_CURRENCY (default usd), TP_MARKET (left out unless set).
"""
import json, os, time, urllib.error, urllib.parse, urllib.request
from .base import BaseSource, Fare

URL = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates"
# Codes in routes.csv that Travelpayouts rejects (HTTP 400) -> the code to send instead.
# Rows are still saved under the routes.csv code.
SEND_AS = {"SIA": "XIY"}   # Xi'an
COUNTRY = {c: k for k, cs in {
    "bn": "BWN", "my": "MYY BKI KUL", "sg": "SIN", "cn": "BJS CKG CTU KMG KWL LJG SHA SIA", "hk": "HKG",
    "tw": "TPE", "id": "JKT DPS", "kr": "SEL CJU", "jp": "TYO OSA FUK SPK", "vn": "SGN HAN DAD",
    "th": "BKK CNX HKT", "ae": "DXB", "gb": "LON", "au": "MEL SYD PER", "nz": "AKL CHC", "tr": "IST", "mv": "MLE",
    "fr": "PAR", "ch": "ZRH", "it": "ROM VCE CTA PMO", "no": "OSL", "rs": "BEG", "ba": "SJJ", "al": "TIA",
    "hr": "ZAG"}.items() for c in cs.split()}
MAX_STOPS = 2   # connecting tickets with more stops than this are not saved


class Source(BaseSource):
    name = "travelpayouts"
    supports_calendar = True
    supports_round_trip = False

    def __init__(self, **kw):
        self.token = os.environ.get("TRAVELPAYOUTS_TOKEN", "")
        if not self.token:
            raise SystemExit("TRAVELPAYOUTS_TOKEN is not set (add it as a repository secret)")
        self.currency = os.environ.get("TP_CURRENCY", "usd").lower()
        self.market = os.environ.get("TP_MARKET", "")

    def _get(self, params):
        q = urllib.parse.urlencode(params)
        req = urllib.request.Request(f"{URL}?{q}", headers={"X-Access-Token": self.token,
                                                            "Accept-Encoding": "identity",
                                                            "User-Agent": "fare-tracker"})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    body = json.load(r)
                break
            except urllib.error.HTTPError as e:
                if e.code != 429 or attempt == 2:
                    why = e.read(200).decode("utf-8", "replace").strip()   # the reason goes in the job log
                    raise RuntimeError(f"HTTP {e.code}: {why}") from e
                time.sleep(65)  # rate limit (600 a minute, shared by all jobs): wait it out
        if not body.get("success", False):
            raise RuntimeError(f"travelpayouts error: {body.get('error') or body}")
        return body.get("data") or []

    def markets(self, origin, destination):
        """Extra caches to search, after the default one. TP_EXTRA_MARKETS=no turns them off."""
        if self.market or os.environ.get("TP_EXTRA_MARKETS", "yes").lower() == "no":
            return []
        return [m for m in dict.fromkeys([COUNTRY.get(destination), "ru"]) if m and m != COUNTRY.get(origin)]

    def calendar(self, origin, destination, year_month, direct_only=True, market=""):
        params = {"origin": SEND_AS.get(origin, origin), "destination": SEND_AS.get(destination, destination),
                  "departure_at": year_month,
                  "one_way": "true", "direct": "true" if direct_only else "false", "sorting": "price",
                  "currency": self.currency, "limit": 1000, "page": 1}
        if market or self.market:
            params["market"] = market or self.market
        for t in self._get(params):
            stops = int(t.get("transfers") or 0)
            if (direct_only and stops) or stops > MAX_STOPS:
                continue
            dep = (t.get("departure_at") or "")[:10]
            if not dep.startswith(year_month):
                continue
            yield Fare(origin, destination, dep, float(t["price"]), self.currency.upper(),
                       airline=t.get("airline", ""), stops=stops, quality="cached",
                       note=f"{t.get('origin_airport', '')}-{t.get('destination_airport', '')} "
                            f"{t.get('airline', '')}{t.get('flight_number', '')}"
                            f"{' ' + str(t['duration_to']) + ' min' if stops and t.get('duration_to') else ''}"
                            f"{' market=' + market if market else ''}".strip())

    def one_way(self, origin, destination, depart_date, direct_only=True):
        for f in self.calendar(origin, destination, depart_date[:7], direct_only):
            if f.depart_date == depart_date:
                yield f
