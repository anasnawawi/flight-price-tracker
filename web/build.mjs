// Copies the newest committed fares beside the page. The page prefers GitHub's live copy and uses this if GitHub cannot be reached.
import { copyFileSync } from "node:fs";
copyFileSync(new URL("../summaries/app.json", import.meta.url), new URL("./public/app.json", import.meta.url));
