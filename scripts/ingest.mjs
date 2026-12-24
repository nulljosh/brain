#!/usr/bin/env node
// Walks the Obsidian wiki + every roadmap.md, chunks, POSTs to /ingest.
// usage: BRAIN_TOKEN=... node scripts/ingest.mjs [--dry] [--words]
import { readFileSync, readdirSync, lstatSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";

const WIKI = join(homedir(), "Library/Mobile Documents/iCloud~md~obsidian/Documents/Code");
const CODE = join(homedir(), "Documents/Code");
const ROOTS = [WIKI, CODE];
const URL_BASE = process.env.BRAIN_URL ?? "https://brain.jaybulb.com";
const MAX = 1500; // chars; bge-base handles ~512 tokens

const SKIP = new Set(["node_modules", "_attic", "_external", "build", "dist", "DerivedData", "Pods", "target", "Intermediate", "Saved", "Binaries"]);
// jt-* are worktrees of joshuatree: the same docs 24 times over, which crowded real answers out
export const skip = (name) => name.startsWith(".") || name.startsWith("jt-") || SKIP.has(name);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (skip(name)) continue;
    const p = join(dir, name);
    const s = lstatSync(p); // lstat: rename symlinks (surf, bookrank) and the LaCie would double or hang the walk
    if (s.isSymbolicLink()) continue;
    if (s.isDirectory()) walk(p, out);
    else if (name.endsWith(".md")) out.push(p);
  }
  return out;
}

// split on blank lines, greedily packing paragraphs up to MAX chars
export function chunk(text, max = MAX) {
  const out = [];
  let buf = "";
  for (const para of text.split(/\n{2,}/)) {
    if (buf && buf.length + para.length > max) {
      out.push(buf);
      buf = "";
    }
    buf = buf ? `${buf}\n\n${para}` : para;
    while (buf.length > max) {
      out.push(buf.slice(0, max));
      buf = buf.slice(max);
    }
  }
  if (buf.trim()) out.push(buf);
  return out;
}

export function collect() {
  const files = [];
  for (const root of ROOTS) {
    try {
      for (const f of walk(root)) {
        // from ~/Documents/Code take only these standard docs and the journal's entries; the wiki root takes everything
        if (root === CODE && !f.startsWith(join(CODE, "journal/_posts/")) && !/\/(roadmap|CLAUDE|README|WHITEPAPER|FAQ|TROUBLESHOOTING)\.md$/i.test(f)) continue;
        files.push(f);
      }
    } catch {}
  }
  const chunks = [];
  for (const f of files) {
    const src = f.replace(homedir(), "~");
    let body;
    try { body = readFileSync(f, "utf8"); } catch { continue; } // ponytail: a file moved mid-run (another session tidying) is skipped, not fatal
    for (const text of chunk(body)) {
      if (text.trim().length < 40) continue;
      // The path goes in the text: a roadmap line rarely names its own project, so "comfrey" only matches via comfrey/roadmap.md
      const body = `${src.replace(/^.*\/Code\//, "")}\n${text}`;
      chunks.push({ id: createHash("sha1").update(src + body).digest("hex"), text: body, source: src });
    }
  }
  return chunks;
}

// Last run's chunk ids. An edited paragraph gets a new id, so without this the old
// passage would stay in the index forever and every run would re-embed everything.
const MANIFEST = new URL("../.ingest-manifest.json", import.meta.url);

async function post(body) {
  const r = await fetch(`${URL_BASE}/ingest`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.BRAIN_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text}`);
  return text;
}

async function main() {
  const chunks = collect();
  const prev = new Set(existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : []);
  const now = new Set(chunks.map((c) => c.id));
  const fresh = chunks.filter((c) => !prev.has(c.id));
  const gone = [...prev].filter((id) => !now.has(id));
  console.log(`${chunks.length} chunks: ${fresh.length} new, ${gone.length} gone`);
  if (process.argv.includes("--dry")) return;
  // once, after the first deploy with the word index: fill it with what was indexed before it existed
  const old = process.argv.includes("--words") ? chunks.filter((c) => prev.has(c.id)) : [];
  for (let i = 0; i < old.length; i += 50) console.log("words", i, await post({ chunks: old.slice(i, i + 50), wordsOnly: true }));
  // save after every batch so a run cut off by the Workers AI daily quota resumes, not restarts
  const save = () => writeFileSync(MANIFEST, JSON.stringify([...prev]));
  for (let i = 0; i < fresh.length; i += 50) {
    const batch = fresh.slice(i, i + 50);
    console.log(i, await post({ chunks: batch }));
    batch.forEach((c) => prev.add(c.id));
    save();
  }
  for (let i = 0; i < gone.length; i += 100) {
    const batch = gone.slice(i, i + 100);
    console.log("del", i, await post({ delete: batch }));
    batch.forEach((id) => prev.delete(id));
    save();
  }
}

if (process.argv[1]?.endsWith("ingest.mjs")) main();
