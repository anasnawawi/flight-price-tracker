import { allOrigins } from "../../lib/reach";
import { priceItinerariesForDate, priceRoundTrip } from "../../lib/search";
import { destinationDisplayName } from "../../lib/fare";
import DateField from "./DateField";

function parseDMY(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((s || "").trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo}-${d}`;
  const check = new Date(`${iso}T00:00:00Z`);
  if (check.getUTCFullYear() != y || check.getUTCMonth() + 1 != +mo || check.getUTCDate() != +d) return null;
  return iso;
}
function toDMY(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function Itinerary({ from, to, result, isoDate }) {
  return (
    <div>
      <div className="total-row">B${result.total} <span className="muted" style={{ fontWeight: 400, fontSize: "0.85rem" }}>
        {result.path.join(" \u2192 ")}
      </span></div>
      <ul className="leg-list">
        {result.legs.map((l, i) => (
          <li key={i}>
            <span>{l.from} &rarr; {l.to}</span>
            <span>
              B${l.price}
              {l.source === "nearest" && <span className="pill">nearest tracked date, {toDMY(l.date)}</span>}
              {l.source === "low" && <span className="pill">no nearby date -- lowest ever seen</span>}
            </span>
          </li>
        ))}
      </ul>
      {result.multiLeg && (
        <p className="note">
          This is {result.legs.length} flights on separate tickets, self-transferring at{" "}
          {result.path.slice(1, -1).join(" and ")}. The total above adds two independently-tracked
          one-way fares. That is usually cheaper than one connecting-flight ticket for the same
          trip, because it assumes you book, check in and clear the transfer yourself -- a live
          search for a single through-ticket will often cost more than this total. That is not a
          tracking error, it is a different, bundled product.
        </p>
      )}
    </div>
  );
}

export default async function TripPage({ searchParams }) {
  const sp = await searchParams;
  const origins = allOrigins();
  const from = origins.includes(sp?.from) ? sp.from : "BWN";
  const to = (sp?.to || "").trim().toUpperCase();
  const dateIso = parseDMY(sp?.date) || sp?.date_iso || null;
  const backIso = parseDMY(sp?.back) || null;
  const name = to ? destinationDisplayName(to) : null;

  let oneWay = null, roundTrip = null;
  if (to && dateIso) {
    oneWay = priceItinerariesForDate(from, to, dateIso);
    if (backIso) roundTrip = priceRoundTrip(from, to, dateIso, backIso);
  }

  return (
    <>
      <h1>{to ? `${from} \u2192 ${to}${name ? ` (${name})` : ""}` : `Search a route from ${from}`}</h1>
      <form className="controls" method="get">
        <label>
          From
          <select name="from" defaultValue={from}>
            {origins.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label>
          To (airport code)
          <input type="text" name="to" defaultValue={to} placeholder="e.g. HKT" maxLength={3} style={{ textTransform: "uppercase", width: "5em" }} />
        </label>
        <DateField name="date" label="Depart" defaultValue={sp?.date || ""} />
        <DateField name="back" label="Return (optional)" defaultValue={sp?.back || ""} />
        <button type="submit">Search</button>
      </form>

      {to && !dateIso && (
        <p className="muted">Enter a departure date (DD/MM/YYYY) to see priced itineraries for {to}.</p>
      )}

      {oneWay && oneWay.length > 0 && (
        <>
          <h2>Outbound, {sp.date}</h2>
          <Itinerary from={from} to={to} result={oneWay[0]} isoDate={dateIso} />
          {oneWay.length > 1 && (
            <p className="muted">{oneWay.length - 1} other way{oneWay.length > 2 ? "s" : ""} to get there, all costlier.</p>
          )}
        </>
      )}
      {oneWay && oneWay.length === 0 && (
        <p className="muted">No priced way found from {from} to {to} yet (or there is no tracked route at all).</p>
      )}

      {roundTrip && (
        <>
          <h2>Return, {sp.back}</h2>
          <Itinerary from={to} to={from} result={roundTrip.back} isoDate={backIso} />
          <p className="note">
            Round trip total: B${roundTrip.total}. This is two single one-way fares added
            together, picked independently for each date -- not a round-trip ticket, and not
            necessarily what a real round-trip booking would cost.
          </p>
        </>
      )}
    </>
  );
}
