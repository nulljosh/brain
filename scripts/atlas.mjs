#!/usr/bin/env node
// Writes public/atlas.json, the data behind the open page at brain.jaybulb.com.
// The index holds private notes, so this fails closed: a file is named only when it is already on
// GitHub in a public repo. Everything else is left out, and only the terminal hears how much.
// usage: node scripts/atlas.mjs   (needs gh signed in)
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { homedir } from "node:os";
import { collect } from "./ingest.mjs";

const CODE = join(homedir(), "Documents/Code");
const VAULT_NOTES = join(homedir(), "Library/Mobile Documents/iCloud~md~obsidian/Documents/Code/notes/");
const run = (cmd, ...args) => {
  try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1e8 }).trim(); } catch { return ""; }
};

// What each project is, for its colour. Anything not listed is a tool.
const KINDS = {
  apps: "nimble epiphany talli echo patois comfrey melete mailbag kernel davey elah eponym bugle plain blackcomb airwell scrounger atlin sighting costanza cartons tocks keyrate flamingo temida stormy secretary pan homeqi dream fieldbook hormuz numen",
  games: "coda hamurapi toroid gastown vancouvervice joshemon mirage duke",
  science: "ergot turing evidna brain",
  writing: "notes journal plan things labs nulljosh.github.io ebooks",
};
export const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].split(" ").includes(name)) ?? "tools";

// Two projects connect when a search for what one does brings back the other. Real answers from the live index.
// Notes, labs and the journal mention everything, so they never count. A match both ways counts for more, and a
// project everyone matches counts for less.
export function rank(found) {
  const seen = {};
  for (const list of Object.values(found)) for (const n of list) seen[n] = (seen[n] ?? 0) + 1;
  const cost = (me, n, i) => i + 2 * Math.log2(seen[n]) - (found[n]?.includes(me) ? 4 : 0);
  return Object.fromEntries(Object.entries(found).map(([me, list]) => [me, list.map((n, i) => [n, cost(me, n, i)]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([n]) => n)]));
}
const EVERYTHING = new Set(["notes", "labs", "journal"]);
async function connect(projects, locate) {
  if (!process.env.BRAIN_TOKEN) return console.log("no BRAIN_TOKEN, so no connections this time");
  const names = new Set(projects.map((p) => p.name)), queue = [...projects], all = {};
  const next = async () => {
    for (let p; (p = queue.pop()); ) {
      const q = p.about || p.name;
      const r = await fetch(`https://brain.jaybulb.com/api/search?limit=20&q=${encodeURIComponent(q)}`, { headers: { authorization: `Bearer ${process.env.BRAIN_TOKEN}` } });
      if (!r.ok) throw new Error(`search ${r.status} for ${p.name}`);
      const found = (await r.json()).results.map((x) => locate(x.source)?.project);
      all[p.name] = [...new Set(found)].filter((n) => n && n !== p.name && !EVERYTHING.has(n) && names.has(n));
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  const near = rank(all);
  for (const p of projects) p.near = near[p.name];
}

// docs: [{ source, passages }]. locate(source) -> { project, path, url, date } when public, else null.
export function build(docs, locate, about = {}) {
  const projects = new Map();
  for (const { source, passages } of docs) {
    const at = locate(source);
    if (!at) continue;
    if (!projects.has(at.project)) projects.set(at.project, { name: at.project, kind: kindOf(at.project), ...about[at.project], passages: 0, docs: [] });
    const p = projects.get(at.project);
    p.passages += passages;
    p.docs.push({ path: at.path, url: at.url, date: at.date, passages });
  }
  const list = [...projects.values()].sort((a, b) => b.passages - a.passages);
  for (const p of list) p.docs.sort((a, b) => b.passages - a.passages);
  return { projects: list };
}

async function main() {
  const repos = new Map(JSON.parse(run("gh", "repo", "list", "nulljosh", "--limit", "500", "--json", "name,visibility,description,homepageUrl") || "[]").map((r) => [r.name, r]));
  if (!repos.size) throw new Error("gh returned no repos, so nothing can be proven public. Not writing.");
  const tops = new Map(), published = new Map();
  const locate = (source) => {
    let file = source.replace(/^~/, homedir());
    const note = file.startsWith(VAULT_NOTES); // the vault's copy of brain/notes/
    if (note) file = join(CODE, "brain/notes", relative(VAULT_NOTES, file));
    const dir = dirname(file);
    if (!tops.has(dir)) tops.set(dir, run("git", "-C", dir, "rev-parse", "--show-toplevel"));
    const top = tops.get(dir);
    if (!top) return null;
    if (!published.has(top)) {
      const name = run("git", "-C", top, "remote", "get-url", "origin").match(/github\.com[:/]nulljosh\/([^/]+?)(\.git)?$/)?.[1];
      const ok = repos.get(name)?.visibility === "PUBLIC";
      published.set(top, { name, files: new Set(ok ? run("git", "-C", top, "ls-tree", "-r", "--name-only", "origin/main").split("\n") : []) });
    }
    const { name, files } = published.get(top);
    const path = relative(top, file);
    if (!files.has(path)) return null;
    const project = note ? "notes" : name === "labs" && path.includes("/") ? path.split("/")[0] : name;
    return { project, path, url: `https://github.com/nulljosh/${name}/blob/main/${path.split("/").map(encodeURIComponent).join("/")}`, date: run("git", "-C", top, "log", "-1", "--format=%cs", "origin/main", "--", path) };
  };
  const counts = new Map();
  for (const c of collect()) counts.set(c.source, (counts.get(c.source) ?? 0) + 1);
  const about = Object.fromEntries([...repos.values()].filter((r) => r.visibility === "PUBLIC").map((r) => [r.name, { about: r.description, site: r.homepageUrl }]));
  about.notes = { about: "My notes in plain markdown, kept in the brain repo." };
  const out = { built: new Date().toISOString().slice(0, 10), ...build([...counts].map(([source, passages]) => ({ source, passages })), locate, about) };
  await connect(out.projects, locate);
  writeFileSync(new URL("../public/atlas.json", import.meta.url), JSON.stringify(out));
  const open = out.projects.reduce((n, p) => n + p.passages, 0);
  console.log(`${open} public passages in ${out.projects.length} projects, ${[...counts.values()].reduce((a, b) => a + b, 0) - open} private ones left out`);
}

if (process.argv[1]?.endsWith("atlas.mjs")) main();
