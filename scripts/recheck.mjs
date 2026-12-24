#!/usr/bin/env node
// Asks the live search what is next for each project with a roadmap, and lists those that don't come first.
// usage: BRAIN_TOKEN=... node scripts/recheck.mjs
import { collect } from "./ingest.mjs";

const URL_BASE = process.env.BRAIN_URL ?? "https://brain.jaybulb.com";
const names = new Set(collect().flatMap((c) => c.source.match(/^~\/Documents\/Code\/(?:.+\/)?([^/]+)\/roadmap\.md$/i)?.[1] ?? []));
if (!names.size) throw new Error("no roadmaps found in ~/Documents/Code");

let first = 0;
for (const name of names) {
  const q = encodeURIComponent(`What is next for ${name}?`);
  const r = await fetch(`${URL_BASE}/api/search?limit=20&q=${q}`, { headers: { authorization: `Bearer ${process.env.BRAIN_TOKEN}` } });
  if (!r.ok) throw new Error(`search ${r.status} for ${name}`);
  const { results } = await r.json();
  const place = results.findIndex((x) => x.source.split("/").some((part) => part === name || part === `${name}.md`));
  if (place === 0) first++;
  else console.log(`${name}: ${place < 0 ? "not found" : `place ${place + 1}`}, behind ${results[0]?.source ?? "nothing"}`);
}
console.log(`${first} of ${names.size} projects come first`);
