// Copies the canonical JSON data and the shared sun logic into the web and mobile apps.
// Run after editing anything in /data or web/js/sun.js:  npm run sync
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const copies = [];
for (const name of ["cities", "events", "tips"]) {
  copies.push(["data/" + name + ".json", "web/data/" + name + ".json"]);
  copies.push(["data/" + name + ".json", "mobile/data/" + name + ".json"]);
}
copies.push(["web/js/sun.js", "mobile/src/sun.js"]);
for (const pair of copies) {
  const to = path.join(root, pair[1]);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(path.join(root, pair[0]), to);
  console.log("synced " + pair[0] + " -> " + pair[1]);
}
