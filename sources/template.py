"""Copy this file to sources/<name>.py to add a real fare source.

Rules for a source module:
  * one class named Source(BaseSource);
  * read any API key from an environment variable (a GitHub secret), never from a file;
  * return Fare objects with the price in the currency the source gives; the main script
    converts to BND itself;
  * return only nonstop fares when direct_only is True (set stops correctly);
  * raise an exception on a failed request; the main script logs it and moves on.
"""
import os
from .base import BaseSource, Fare


class Source(BaseSource):
    name = "template"
    supports_calendar = False      # True if calendar() works (one request per route-month)
    supports_round_trip = False    # True if round_trip() works (needed by the weekly job)

    def __init__(self, **kw):
        self.key = os.environ.get("FARE_API_KEY", "")
        if not self.key:
            raise SystemExit("FARE_API_KEY is not set (add it as a repository secret)")

    def one_way(self, origin, destination, depart_date, direct_only=True):
        raise NotImplementedError("write the request for your chosen fare source here")
