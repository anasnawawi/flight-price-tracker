// Copies the newest committed fares beside the page. The page prefers GitHub's live copy and uses this if GitHub cannot be reached.
import { copyFileSync } from "node:fs";
for (const f of ["app.json", "history.json", "buy.json"])
  copyFileSync(new URL("../summaries/" + f, import.meta.url), new URL("./public/" + f, import.meta.url));
