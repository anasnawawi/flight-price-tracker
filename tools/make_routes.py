"""Build routes.csv from the old tracker's v3.6 route tables (parsed with ast, never executed)."""
import ast, csv, sys
src = open(sys.argv[1]).read()
tree = ast.parse(src)
want = {"DEST", "DIRECT", "GATEWAYS", "FEEDERS", "HOPS", "CITY_AIRPORTS", "ORIGINS"}
V = {}
for node in tree.body:
    if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
        n = node.targets[0].id
        if n in want:
            v = node.value
            # HOPS = """...""".split()  /  DIRECT values use "...".split()
            def ev(x):
                if isinstance(x, ast.Call) and isinstance(x.func, ast.Attribute) and x.func.attr == "split":
                    return ev(x.func.value).split()
                if isinstance(x, ast.Dict):
                    return {ev(k): ev(val) for k, val in zip(x.keys, x.values)}
                if isinstance(x, (ast.List, ast.Tuple)):
                    return [ev(e) for e in x.elts]
                if isinstance(x, ast.Set):
                    return {ev(e) for e in x.elts}
                if isinstance(x, ast.BinOp):  # implicit string concatenation in parens is a Constant already
                    return ev(x.left) + ev(x.right)
                return ast.literal_eval(x)
            V[n] = ev(v)
HUBS = list(V["ORIGINS"])
DEST, DIRECT, GW, FEED, HOPS, CA = V["DEST"], V["DIRECT"], V["GATEWAYS"], V["FEEDERS"], V["HOPS"], V["CITY_AIRPORTS"]
FAR = {"LON", "PAR", "IST", "ROM", "ZRH", "DXB", "SYD", "MEL"}  # 6+ hours from the hubs
WEEKLY_RT = {("BWN", "LON"), ("SIN", "ROM"), ("KUL", "IST"), ("SIN", "IST")}
rows = {}
def add(o, d, kind, every, long_haul, rt):
    for a, b, k in ((o, d, kind), (d, o, {"OUT": "BACK"}.get(kind, kind))):
        key = (a, b)
        if key in rows: continue
        rows[key] = dict(origin=a, destination=b, fare_type=k, every_n_nights=every,
                         long_haul="yes" if long_haul else "no", weekly_round_trip="yes" if rt and a == o else "no")
for h in HUBS:
    for d in DIRECT[h]:
        add(h, d, "OUT", 1, d in FAR, (h, d) in WEEKLY_RT)
for o, d in FEED:
    add(o, d, "FEED", 1, False, False)
for c, gs in GW.items():
    for g in gs:
        add(g, c, "GATE", 2, False, False)
for p in HOPS:
    o, d = p.split("-")
    add(o, d, "HOP", 8, False, False)
def name(c): return DEST.get(c, (V["ORIGINS"].get(c, c),))[0]
def region(c): return "Hub" if c in HUBS else DEST.get(c, ("", ""))[1]
def airports(c): return " ".join(sorted(CA.get(c, {c})))
w = csv.writer(open(sys.argv[2], "w", newline=""))
w.writerow(["origin", "destination", "origin_name", "destination_name", "region", "fare_type", "every_n_nights",
            "long_haul", "weekly_round_trip", "origin_airports", "destination_airports", "active"])
order = {"OUT": 0, "BACK": 1, "FEED": 2, "GATE": 3, "HOP": 4}
for r in sorted(rows.values(), key=lambda r: (order[r["fare_type"]], r["origin"], r["destination"])):
    reg = region(r["destination"]) if r["destination"] not in HUBS else region(r["origin"])
    w.writerow([r["origin"], r["destination"], name(r["origin"]), name(r["destination"]), reg, r["fare_type"],
                r["every_n_nights"], r["long_haul"], r["weekly_round_trip"], airports(r["origin"]),
                airports(r["destination"]), "yes"])
import collections
print(len(rows), collections.Counter(r["fare_type"] for r in rows.values()))
print("weekly RT", [k for k, r in rows.items() if r["weekly_round_trip"] == "yes"])
