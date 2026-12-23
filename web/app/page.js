import { allOrigins } from "../lib/reach";
import { reachableFrom } from "../lib/reach";
import { floorPriceTo } from "../lib/search";
import { destinationDisplayName } from "../lib/fare";
import { loadIndex } from "../lib/data";

const HOME_HUBS = ["BWN", "MYY", "BKI", "KUL", "SIN"];

export default async function Home({ searchParams }) {
  const sp = await searchParams;
  const origins = allOrigins();
  const from = (sp?.from && origins.includes(sp.from)) ? sp.from : (origins.includes("BWN") ? "BWN" : origins[0]);

  const dests = reachableFrom(from);
  const rows = [];
  for (const d of dests) {
    const f = floorPriceTo(from, d);
    if (!f) continue;
    rows.push({ dest: d, name: destinationDisplayName(d), ...f });
  }
  rows.sort((a, b) => a.total - b.total);

  const idx = loadIndex();

  return (
    <>
      <h1>Where can {from} get you, cheaply?</h1>
      <form className="controls" method="get">
        <label>
          From
          <select name="from" defaultValue={from}>
            {origins.map((o) => (
              <option key={o} value={o}>{o}{HOME_HUBS.includes(o) ? " (hub)" : ""}</option>
            ))}
          </select>
        </label>
        <button type="submit">Show destinations</button>
      </form>

      <p className="note">
        Prices here are each leg&rsquo;s lowest-ever-tracked fare, added together -- a floor, not a
        quote for any single day. Pick a destination to search real dates. A route needing more
        than one flight is priced as separate one-way tickets, never as one connecting fare.
      </p>

      <table>
        <thead>
          <tr>
            <th>Destination</th>
            <th>Route</th>
            <th className="price">From (BND)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.dest}>
              <td><a href={`/trip?from=${from}&to=${r.dest}`}>{r.name}</a></td>
              <td className="muted">
                {r.path.join(" \u2192 ")}
                {r.multiLeg && <span className="pill">2 flights, separate tickets</span>}
              </td>
              <td className="price">{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="muted">No priced routes found from {from} yet.</p>}
      <p className="muted" style={{ marginTop: "1rem" }}>
        Data built {idx.built}, {idx.routes.length} routes tracked in total.
      </p>
    </>
  );
}
