"""What every fare source returns, and the interface it must offer."""
from dataclasses import dataclass, field
from typing import Iterable, Optional


@dataclass
class Fare:
    origin: str              # city or airport code as in routes.csv
    destination: str
    depart_date: str         # YYYY-MM-DD
    price: float             # in `currency`
    currency: str            # ISO code, e.g. USD, MYR, SGD
    return_date: Optional[str] = None   # set only for a real round-trip ticket
    airline: str = ""
    stops: int = 0
    quality: str = "live"    # live = searched tonight, cached = the source's own stored price
    note: str = ""


class BaseSource:
    """A fare source.

    supports_calendar = True means `calendar()` returns the cheapest fare for every day of a
    month in ONE request. That cuts the nightly search count by about 30 times, so prefer it.
    """
    name = "base"
    supports_calendar = False
    supports_round_trip = False

    def calendar(self, origin: str, destination: str, year_month: str, direct_only: bool = True) -> Iterable[Fare]:
        raise NotImplementedError

    def one_way(self, origin: str, destination: str, depart_date: str, direct_only: bool = True) -> Iterable[Fare]:
        raise NotImplementedError

    def round_trip(self, origin: str, destination: str, depart_date: str, return_date: str,
                   direct_only: bool = True) -> Iterable[Fare]:
        raise NotImplementedError
