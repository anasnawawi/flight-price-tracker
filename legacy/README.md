# Old tracker data (Google Drive "Flight Price Tracker", Sep 25 to Dec 23, 2026)

Moved by `tools/migrate_old_tracker.py` from the 295 nightly "Flight prices" sheets
(47,424 rows) in the Drive folder's "Daily snapshots" subfolder.

| | Rows |
|---|---|
| Moved into `data/fares-2026-09.csv` to `data/fares-2026-12.csv` | 36,189 |
| of which one-way | 25,388 |
| of which round trip (old stays of 1 to 10 days) | 10,801 |
| of which marked `legacy_stored_copy` (nights from Dec 8 on) | 8,755 |
| Left out, listed with the reason in `old-rows-left-out.csv` | 11,235 |

Left out:
- 10,322 connecting itineraries (old "ITIN" rows) and 632 other fares with 1 or 2 stops. The new tracker is nonstop only.
- 272 Trip.com fares more than 240 days ahead (the old tracker's own rule: these were mis-dated page reads).
- 8 round trips that returned before they departed, 1 exact duplicate.

Things to know:
- Old rows have `search_time_utc` empty and `job` = `migrated`.
- `source` is `old-tracker/trip.com` or `old-tracker/skyscanner-month`. Skyscanner rows are the cheapest day of a month, not a full calendar.
- From Dec 8 the old run log says most pages were stored copies dated Sep to Dec, not live pages. Those rows keep their prices but are marked `legacy_stored_copy`, and the app summaries skip them, because the night they were "seen" is not when the fare really showed.
- 661 rows are on routes no longer tracked (mostly Manila legs from an older version). They are kept, with a note.
- Not moved: the weekly "Destination league", monthly "Seasonality snapshot" and "Tracker state" files. They are summaries built from the same daily rows, so `build_summaries.py` rebuilds what the app needs.
