#!/usr/bin/env python3
"""Nightly and weekly fare searches for the flight price tracker.

  python fetch_fares.py nightly --group BWN        # one-way fares for routes in that group
  python fetch_fares.py weekly                      # real round trips on weekly_round_trip routes
  python fetch_fares.py nightly --group BWN --source demo --dry-run   # test without a real source

Groups (one GitHub job each): BWN, MYY, BKI, KUL, SIN = routes from or to that hub;
OTHER = hops and gateway legs between destinations.

Rotation (nightly):
  * travel dates 0-60 days ahead are searched every night;
  * travel dates 61-330 days ahead are split into 7 groups, one group a night, so each date
    is searched once a week;
  * a route with every_n_nights = N (gateways 2, hops 8, THRU 2) runs on every Nth night only.
  * routes from or to BWN, MYY and BKI are also searched for tickets with 1 or 2 stops. THRU routes
    have no nonstop flight, so they are searched for those tickets only.
  * a source with several caches ("markets") is asked once per market; the log shows what each added.
With a source that has a month calendar, each route needs ~11 requests a night instead.

Every fare is written to the CSV the moment it arrives, so a crash or time-out keeps what was found.
"""
import argparse, csv, datetime as dt, glob, os, re, sys, time, traceback

import fx
import sources

HUBS = ["BWN", "MYY", "BKI", "KUL", "SIN"]
GROUPS = HUBS + ["OTHER"]
STARTS = {"BWN", "MYY", "BKI"}   # trips start and end here, so these also get one-ticket connecting fares
NEAR_DAYS, FAR_DAYS, FAR_SPLIT = 60, 330, 7
STAYS = (5, 9, 15)
FIELDS = ["search_date", "search_time_utc", "job", "source", "quality", "fare_type", "origin", "destination",
          "trip", "depart_date", "return_date", "stay_days", "days_before", "price_bnd", "price_orig",
          "currency", "fx_bnd_per_unit", "airline", "stops", "note"]


def load_routes(path="routes.csv"):
    with open(path, newline="") as f:
        return [r for r in csv.DictReader(f) if r.get("active", "yes") == "yes"]


def group_of(r):
    if r["origin"] in HUBS:
        return r["origin"]
    if r["destination"] in HUBS:
        return r["destination"]
    return "OTHER"


def routes_tonight(routes, group, run):
    day = run.toordinal()
    out = []
    for i, r in enumerate(routes):
        if group_of(r) != group:
            continue
        n = max(1, int(r.get("every_n_nights") or 1))
        if (i + day) % n == 0:
            out.append(r)
    return out


def dates_tonight(run):
    day = run.toordinal()
    for k in range(0, FAR_DAYS + 1):
        d = run + dt.timedelta(days=k)
        if k <= NEAR_DAYS or d.toordinal() % FAR_SPLIT == day % FAR_SPLIT:
            yield d


def dates_weekly(run, per_stay=None, far_step=3):
    """Weekly round trips. Candidate dates: every day for 60 days, then every 3rd day out to 330 days.

    per_stay = N keeps only N of them each week, spread across the whole window and shifted by one
    step each week, so over the weeks every candidate date gets its turn. This is what keeps the
    Sunday job inside SerpApi's free 250 searches a month.
    """
    cands = [run + dt.timedelta(days=k) for k in range(1, FAR_DAYS + 1)
             if k <= NEAR_DAYS or (k - NEAR_DAYS) % far_step == 0]
    if not per_stay or per_stay >= len(cands):
        yield from cands
        return
    step = len(cands) / per_stay
    week = run.toordinal() // 7
    offset = week % max(1, int(step))
    for i in range(per_stay):
        yield cands[int(offset + i * step) % len(cands)]


def rt_used_this_month(run, data_dir="data"):
    """Round-trip requests already made this month, read from the saved weekly job logs."""
    used = 0
    for p in glob.glob(os.path.join(data_dir, "logs", f"weekly-*-{run.strftime('%Y-%m')}-*.log")):
        for line in open(p):
            m = re.search(r"requests=(\d+)", line)
            if line.startswith("done") and m:
                used += int(m.group(1))
    return used


class Writer:
    """Appends rows and flushes after each one."""

    def __init__(self, path):
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        new = not os.path.exists(path)
        self.f = open(path, "a", newline="")
        self.w = csv.DictWriter(self.f, FIELDS)
        if new:
            self.w.writeheader()
        self.count = 0

    def add(self, row):
        self.w.writerow(row)
        self.f.flush()
        self.count += 1

    def close(self):
        self.f.close()


def to_row(fare, route, run, job, src_name, rates):
    cur = fare.currency.upper()
    rate = rates.get(cur)
    if rate is None:
        return None
    dep = dt.date.fromisoformat(fare.depart_date)
    if dep < run:
        return None
    stay = ""
    if fare.return_date:
        stay = (dt.date.fromisoformat(fare.return_date) - dep).days
        if stay < 0:
            return None
    now = dt.datetime.now(dt.timezone.utc)
    return {
        "search_date": run.isoformat(), "search_time_utc": now.strftime("%H:%M"), "job": job,
        "source": src_name, "quality": fare.quality, "fare_type": route["fare_type"],
        "origin": route["origin"], "destination": route["destination"],
        "trip": "RT" if fare.return_date else "OW", "depart_date": fare.depart_date,
        "return_date": fare.return_date or "", "stay_days": stay, "days_before": (dep - run).days,
        "price_bnd": round(fare.price * rate, 2), "price_orig": fare.price, "currency": cur,
        "fx_bnd_per_unit": round(rate, 6), "airline": fare.airline, "stops": fare.stops, "note": fare.note,
    }


def nonstop_modes(r):
    """Which searches a route needs: [True] nonstop only, [False] any ticket, or both."""
    ends = {r["origin"], r["destination"]}
    if r["fare_type"] == "THRU":
        return [False]
    return [True, False] if ends & STARTS and not ends <= STARTS else [True]


def cheapest_per_date(fares):
    """The cheapest nonstop and the cheapest connecting ticket for each date."""
    best = {}
    for f in fares:
        k = (f.depart_date, f.return_date, f.stops > 0)
        if k not in best or f.price < best[k].price:
            best[k] = f
    return best.values()


def months_ahead(run):
    last = run + dt.timedelta(days=FAR_DAYS)
    y, m = run.year, run.month
    while (y, m) <= (last.year, last.month):
        yield f"{y}-{m:02d}"
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def call(fn, *a, retries=2, pause=2.0):
    for attempt in range(retries + 1):
        try:
            return list(fn(*a))
        except NotImplementedError:
            raise
        except Exception:
            if attempt == retries:
                raise
            time.sleep(pause * (attempt + 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["nightly", "weekly"])
    ap.add_argument("--group", default="ALL", help="BWN, MYY, BKI, KUL, SIN, OTHER or ALL")
    ap.add_argument("--source", default="", help="default: FARE_SOURCE (nightly) or RT_SOURCE (weekly)")
    ap.add_argument("--dates-per-stay", type=int,
                    default=int(os.environ.get("WEEKLY_DATES_PER_STAY", "4") or 4),
                    help="weekly: departure dates searched per route and stay (0 = all)")
    ap.add_argument("--monthly-limit", type=int, default=int(os.environ.get("MONTHLY_RT_LIMIT", "250") or 0),
                    help="weekly: stop when this month's round-trip requests reach this (0 = no limit)")
    ap.add_argument("--date", help="run date YYYY-MM-DD (default: today in Brunei)")
    ap.add_argument("--out-dir", default="out")
    ap.add_argument("--max-requests", type=int, default=int(os.environ.get("MAX_REQUESTS", "0") or 0),
                    help="stop after this many requests (0 = no limit)")
    ap.add_argument("--delay", type=float, default=float(os.environ.get("REQUEST_DELAY", "0.5")))
    ap.add_argument("--dry-run", action="store_true", help="only print what would be searched")
    a = ap.parse_args()
    if not a.source:
        a.source = os.environ.get("FARE_SOURCE" if a.mode == "nightly" else "RT_SOURCE", "")
    if not a.source:
        sys.exit("No fare source chosen. Set the FARE_SOURCE / RT_SOURCE repository variables (see README).")

    brunei_now = dt.datetime.now(dt.timezone(dt.timedelta(hours=8)))
    run = dt.date.fromisoformat(a.date) if a.date else brunei_now.date()
    routes = load_routes()
    groups = GROUPS if a.group == "ALL" else [a.group]

    if a.mode == "nightly":
        todo = [r for g in groups for r in routes_tonight(routes, g, run)]
    else:
        todo = [r for r in routes if r.get("weekly_round_trip") == "yes"]
    if a.dry_run:
        n_dates = sum(1 for _ in (dates_tonight(run) if a.mode == "nightly" else dates_weekly(run, a.dates_per_stay)))
        print(f"{run} {a.mode} groups={groups}: {len(todo)} routes; per-day searches would be "
              f"{len(todo) * (n_dates if a.mode == 'nightly' else n_dates * len(STAYS))}; "
              f"calendar requests would be {len(todo) * len(list(months_ahead(run)))}")
        for r in todo:
            print(" ", r["origin"], r["destination"], r["fare_type"])
        return

    src = sources.load(a.source)
    rates, fx_src = fx.fetch_rates()
    job = f"{a.mode}-{a.group}"
    out = Writer(os.path.join(a.out_dir, f"{job}-{run.isoformat()}.csv"))
    log_path = os.path.join(a.out_dir, f"{job}-{run.isoformat()}.log")
    log = open(log_path, "a")
    log.write(f"run {run} {job} source={src.name} fx={fx_src} routes={len(todo)}\n")
    fx.save_rates(rates, fx_src, run.isoformat(), a.out_dir)

    requests = failures = 0
    bad_markets, good_markets, market_fails, market_new = set(), set(), {}, {}
    cap = a.max_requests
    if a.mode == "weekly" and a.monthly_limit:
        left = max(0, a.monthly_limit - rt_used_this_month(run))
        log.write(f"monthly round-trip limit {a.monthly_limit}, {left} left this month\n")
        cap = min(cap, left) if cap else left
        if cap == 0:
            log.write("monthly limit reached, no searches\n")

    def budget_left():
        if a.mode == "weekly" and a.monthly_limit:
            return requests < cap
        return not cap or requests < cap

    try:
        for r in todo:
            o, d = r["origin"], r["destination"]
            try:
                if a.mode == "nightly" and src.supports_calendar:
                    extra = src.markets(o, d) if hasattr(src, "markets") else []
                    for ym in months_ahead(run):
                        fares, main_ok = [], None
                        for nonstop in nonstop_modes(r):
                            for market in [""] + extra:
                                if market in bad_markets or not budget_left():
                                    continue
                                requests += 1
                                try:
                                    got = call(src.calendar, o, d, ym, nonstop, *([market] if market else []))
                                except Exception as e:
                                    if not market:
                                        if main_ok is None and not fares:
                                            raise          # the plain search failed: give up on this route
                                        log.write(f"fail {o}-{d} {ym} connecting: {e}\n")
                                    else:                  # an extra market must never cost the route
                                        log.write(f"fail market {market} {o}-{d} {ym}: {e}\n")
                                        market_fails[market] = market_fails.get(market, 0) + 1
                                        if market_fails[market] >= 3 and market not in good_markets:
                                            bad_markets.add(market)
                                            log.write(f"market {market} skipped for the rest of this run\n")
                                    failures += 1
                                    continue
                                if not market:
                                    main_ok = True
                                known = {(f.depart_date, f.stops > 0): f.price for f in cheapest_per_date(fares)}
                                for f in cheapest_per_date(got):
                                    p = known.get((f.depart_date, f.stops > 0))
                                    name = (market or "default") + ("" if nonstop else " connecting")
                                    t = market_new.setdefault(name, [0, 0])
                                    t[0] += p is None
                                    t[1] += p is not None and f.price < p
                                    good_markets.add(market)
                                fares += got
                                time.sleep(a.delay)
                        if not budget_left() and not fares:
                            break
                        for f in cheapest_per_date(fares):
                            row = to_row(f, r, run, job, src.name, rates)
                            if row and row["days_before"] <= FAR_DAYS:
                                out.add(row)
                elif a.mode == "nightly":
                    for day in dates_tonight(run):
                        if not budget_left():
                            break
                        requests += 1
                        try:
                            fares = call(src.one_way, o, d, day.isoformat(), True)
                        except NotImplementedError:
                            raise
                        except Exception as e:
                            failures += 1
                            log.write(f"fail {o}-{d} {day}: {e}\n")
                            continue
                        for f in cheapest_per_date(fares):
                            row = to_row(f, r, run, job, src.name, rates)
                            if row:
                                out.add(row)
                        time.sleep(a.delay)
                else:  # weekly real round trips
                    if not src.supports_round_trip:
                        sys.exit(f"source {src.name} cannot search round trips")
                    for day in dates_weekly(run, a.dates_per_stay):
                        for stay in STAYS:
                            if not budget_left():
                                break
                            back = day + dt.timedelta(days=stay)
                            requests += 1
                            try:
                                fares = call(src.round_trip, o, d, day.isoformat(), back.isoformat(), True)
                            except Exception as e:
                                failures += 1
                                log.write(f"fail RT {o}-{d} {day}+{stay}: {e}\n")
                                continue
                            for f in cheapest_per_date(fares):
                                row = to_row(f, r, run, job, src.name, rates)
                                if row:
                                    out.add(row)
                            time.sleep(a.delay)
            except NotImplementedError:
                raise
            except Exception as e:
                failures += 1
                log.write(f"fail route {o}-{d}: {e}\n")
    except NotImplementedError as e:
        log.write(f"source not ready: {e}\n")
        raise
    finally:
        out.close()
        for name, t in sorted(market_new.items()):
            log.write(f"search {name}: {t[0]} new dates, {t[1]} cheaper\n")
        log.write(f"done rows={out.count} requests={requests} failures={failures}"
                  f"{' (budget reached)' if not budget_left() else ''}\n")
        log.close()
        print(open(log_path).read())


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc()
        sys.exit(1)
