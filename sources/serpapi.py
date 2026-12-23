"""SerpApi Google Flights: real round-trip tickets for the Sunday job.

Needs the secret SERPAPI_KEY. The free plan is 250 searches a month, so the weekly job samples a
few departure dates per route and stay (see WEEKLY_DATES_PER_STAY in fetch_fares.py).
One request per search: nonstop only (stops=1), round trip (type=1), economy, 1 adult. The price
is the round-trip price Google Flights shows for the cheapest outbound option; the return flight
details need a second request, which this file does not make, to save searches.
Optional variables: SERPAPI_CURRENCY (default USD), SERPAPI_GL (default my), SERPAPI_HL (default en).
"""
import json, os, urllib.parse, urllib.request
from .base import BaseSource, Fare
from .airports import airports

URL = "https://serpapi.com/search"


class Source(BaseSource):
    name = "serpapi"
    supports_calendar = False
    supports_round_trip = True

    def __init__(self, **kw):
        self.key = os.environ.get("SERPAPI_KEY", "")
        if not self.key:
            raise SystemExit("SERPAPI_KEY is not set (add it as a repository secret)")
        self.currency = os.environ.get("SERPAPI_CURRENCY", "USD").upper()
        self.gl = os.environ.get("SERPAPI_GL", "my")
        self.hl = os.environ.get("SERPAPI_HL", "en")

    def _get(self, params):
        q = urllib.parse.urlencode({**params, "engine": "google_flights", "api_key": self.key,
                                    "currency": self.currency, "gl": self.gl, "hl": self.hl})
        with urllib.request.urlopen(urllib.request.Request(f"{URL}?{q}", headers={"User-Agent": "fare-tracker"}),
                                    timeout=90) as r:
            body = json.load(r)
        if body.get("error"):
            if "hasn't returned any results" in str(body["error"]):
                return {}
            raise RuntimeError(f"serpapi error: {body['error']}")
        return body

    def round_trip(self, origin, destination, depart_date, return_date, direct_only=True):
        body = self._get({"departure_id": ",".join(airports(origin)), "arrival_id": ",".join(airports(destination)),
                          "outbound_date": depart_date, "return_date": return_date, "type": 1,
                          "stops": 1 if direct_only else 0, "adults": 1, "travel_class": 1})
        options = (body.get("best_flights") or []) + (body.get("other_flights") or [])
        best = None
        for o in options:
            legs = o.get("flights") or []
            if direct_only and len(legs) != 1:
                continue
            if o.get("price") and (best is None or o["price"] < best["price"]):
                best = o
        if best:
            leg = best["flights"][0]
            yield Fare(origin, destination, depart_date, float(best["price"]), self.currency,
                       return_date=return_date, airline=leg.get("airline", ""), stops=0, quality="live",
                       note=f"{leg.get('departure_airport', {}).get('id', '')}-"
                            f"{leg.get('arrival_airport', {}).get('id', '')} {leg.get('flight_number', '')}".strip())
