"""Made-up prices, for testing the workflows end to end. Never use for real data:
every row it makes is marked quality=demo, and the summary builder skips demo rows."""
import datetime as dt
import hashlib
from .base import BaseSource, Fare


def _price(*parts):
    h = int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:8], 16)
    return 80 + h % 400


class Source(BaseSource):
    name = "demo"
    supports_calendar = True
    supports_round_trip = True

    def __init__(self, **kw):
        pass

    def calendar(self, origin, destination, year_month, direct_only=True):
        y, m = map(int, year_month.split("-"))
        d = dt.date(y, m, 1)
        while d.month == m:
            yield Fare(origin, destination, d.isoformat(), _price(origin, destination, d.isoformat()), "USD",
                       airline="Demo Air", quality="demo")
            d += dt.timedelta(days=1)

    def one_way(self, origin, destination, depart_date, direct_only=True):
        yield Fare(origin, destination, depart_date, _price(origin, destination, depart_date), "USD",
                   airline="Demo Air", quality="demo")

    def round_trip(self, origin, destination, depart_date, return_date, direct_only=True):
        p = _price(origin, destination, depart_date) + _price(destination, origin, return_date) * 0.8
        yield Fare(origin, destination, depart_date, round(p), "USD", return_date=return_date,
                   airline="Demo Air", quality="demo")
