import { readFileSync, writeFileSync } from "node:fs";
import { Catalog, InvalidListing, requestFor } from "./catalog.mjs";
import { readPublished } from "./npm.mjs";

const catalog = new Catalog(JSON.parse(readFileSync("index.json", "utf8")));
const requests = JSON.parse(readFileSync(0, "utf8")).flat().map(requestFor).filter(Boolean);
const now = new Date().toISOString();
const lookups = new Map();
const replies = [];
let deferred = 0;

function load(name) {
  if (!lookups.has(name)) lookups.set(name, readPublished(name));
  return lookups.get(name);
}

for (const request of requests) {
  const { number } = request;
  try {
    const comment = await catalog.review(request, load, now);
    replies.push({ number, comment, reason: "completed" });
  } catch (error) {
    if (error instanceof InvalidListing) {
      replies.push({ number, comment: `${error.message} Correct the package or request and submit again.`, reason: "not planned" });
    } else {
      console.error(`Issue #${number} left open:`, error);
      // Finish unrelated requests, then surface the operational failure in Actions.
      deferred++;
    }
  }
}

if (requests.length) writeFileSync("index.json", `${JSON.stringify(catalog, null, 2)}\n`);
console.log(JSON.stringify({ replies, deferred }));
