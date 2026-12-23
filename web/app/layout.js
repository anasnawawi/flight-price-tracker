import "./globals.css";

export const metadata = {
  title: "Fare Check",
  description: "Fares drawn nightly from your own flight-price-tracker data.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="site-head">
          <a className="brand" href="/">Fare Check</a>
          <span className="tag">BND fares, built from flight-price-tracker</span>
        </header>
        <main>{children}</main>
        <footer className="site-foot">
          Data: nightly Travelpayouts searches + weekly Google Flights round trips. Prices are
          cached snapshots, not live quotes -- always confirm on the airline or agent before buying.
        </footer>
      </body>
    </html>
  );
}
