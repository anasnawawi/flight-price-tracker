# Flight price tracker

Nightly one-way fares from BWN, MYY, BKI, KUL and SIN (nonstop, plus tickets with 1 or 2 stops from and
to BWN, MYY and BKI), plus weekly real round trips on a
few long-haul routes. Prices are in BND. Data feeds a calendar web app (built separately).

## Files

| File | What it is |
|---|---|
| `routes.csv` | Every route searched: 758 one-way routes (85 hub routes each way, 14 feeders, 86 gateway legs, 262 hops, 226 THRU). Edit `active`, `every_n_nights` or `weekly_round_trip` to change what runs. |
| `fetch_fares.py` | The search script. Writes each fare the moment it arrives. |
| `sources/` | Fare sources, one file each. `travelpayouts.py` (nightly one-ways), `serpapi.py` (Sunday round trips), `demo.py` (made-up prices for tests), `template.py` (pattern for another source). |
| `fx.py` | One exchange-rate request a night, SGD based (BND = SGD 1:1). Falls back to the last saved rates. |
| `merge_results.py` | Joins the parallel jobs' output into `data/`, three files a month from January 2027 (`fares-YYYY-MM-01`, `-11`, `-21`). |
| `web/` | The Fare Check website (static, hosted on Vercel). Reads `summaries/app.json`. |
| `build_summaries.py` | Writes small per-route JSON files in `summaries/` for the app. |
| `web/history.cjs` | Run by `build_summaries.py`. Keeps `summaries/history.json` (cheapest price per destination each night) and `summaries/buy.json` (the same for each travel month, from 24 Dec 2026; only nights from 1 Jan 2027 count toward a verdict). The "when to buy" guide needs 30 nights of it. Do not delete these files. |
| `data/` | The archive: CSV files by search date, exchange rates, job logs. |
| `legacy/` | Notes on the old Google Drive data, and the rows that could not be moved. |
| `.github/workflows/` | `nightly.yml` (2 AM Brunei, 6 parallel jobs) and `weekly.yml` (Sunday 4 AM Brunei). |

## Fare row columns (`data/fares-YYYY-MM.csv`)

`search_date, search_time_utc, job, source, quality, fare_type, origin, destination, trip, depart_date,
return_date, stay_days, days_before, price_bnd, price_orig, currency, fx_bnd_per_unit, airline, stops, note`

- `trip`: OW = one-way, RT = a real round-trip ticket.
- `quality`: `live`, `cached` (the source's stored price), `legacy`, `legacy_stored_copy`, `demo`.
- `fare_type`: OUT (hub to destination), BACK, FEED (between the hubs), GATE (gateway leg), HOP (destination to destination),
  THRU (BWN, MYY or BKI to or from a destination with no tracked nonstop flight: one ticket with stops).

## Search plan

- Travel dates 0 to 330 days ahead: every night, one request per route per month. (A source without
  a month calendar would search days 61 to 330 in 7 groups, one a night.)
- Gateway legs and THRU routes run every 2nd night, hops every 8th night (`every_n_nights`).
- Nightly source: Travelpayouts, about 13,000 requests a night across 6 jobs, inside its 600 a minute.
  Each route is asked for in up to 3 caches ("markets"): the origin's country, the destination's
  country and Russia. The job log ends with what each one added. To go back to one, set the variable
  `TP_EXTRA_MARKETS` = `no`. Its prices are cached from Aviasales users' recent searches, so rows are
  marked `cached`, and a date nobody searched lately has no price.
- Weekly round trips (SerpApi Google Flights, live): routes with `weekly_round_trip = yes`
  (BWN-LON, SIN-ROM, KUL-IST, SIN-IST), stays of 5, 9 and 15 days.
  To stay inside SerpApi's free 250 searches a month, each Sunday searches 4 departure dates per
  route and stay: 4 routes x 3 stays x 4 dates = 48 searches, 240 in a 5-Sunday month. The 4 dates
  are spread over the next 330 days and move each week. The job also stops at 250 a month
  (`MONTHLY_RT_LIMIT`), counted from its own logs, so a manual run cannot overspend.

Check tonight's numbers without searching: `python fetch_fares.py nightly --group KUL --source demo --dry-run`.

## Setup

1. Create the repository (public, so Actions minutes are free) and push these files.
2. Get the two keys: the Travelpayouts API token (Travelpayouts profile > API token) and the SerpApi
   private key (SerpApi dashboard). Both are free to start.
3. Settings > Secrets and variables > Actions > Secrets: add `TRAVELPAYOUTS_TOKEN` and `SERPAPI_KEY`.
   Keys go only here, never in a file.
4. Optional variables: `FARE_SOURCE` (default `travelpayouts`), `RT_SOURCE` (default `serpapi`),
   `WEEKLY_DATES_PER_STAY` (default 4), `MONTHLY_RT_LIMIT` (default 250), `MAX_REQUESTS`,
   `REQUEST_DELAY` (default 0.7 seconds).
5. Actions tab > "Nightly one-way fares" > Run workflow, with `max_requests` = 20, to test.
   Test the weekly job with `max_requests` = 3: each request uses one of the 250 free searches.
6. To test with made-up prices, set `FARE_SOURCE` = `demo`. Demo rows are marked `demo` and the app
   summaries skip them. Delete them from `data/` after testing.

GitHub pauses scheduled workflows in a repository with no activity for 60 days; the nightly commits keep it active.

## App notes

- Load `summaries/index.json`, then `summaries/routes/ORIGIN-DEST.json` for the routes on screen.
- A "round trip" built from two picked days is two single fares added together. Show it as
  "two single fares, not a round-trip ticket".
- `first_seen` = "first seen by us": the earliest night the fare was at or below today's price.
- `buy_timing` needs a few months of nights before it means much.
