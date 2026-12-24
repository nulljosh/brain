import assert from "node:assert";
import { chunk, skip } from "./ingest.mjs";
import { build, rank } from "./atlas.mjs";
import { callTool } from "../src/tools.ts";

const p = "x".repeat(100);
assert.equal(chunk(`${p}\n\n${p}`, 1000).length, 1, "small doc stays one chunk");
assert.equal(chunk(`${p}\n\n${p}`, 150).length, 2, "splits on paragraph when over max");
assert.ok(chunk("y".repeat(5000), 1000).length >= 5, "hard-splits a single huge paragraph");
assert.ok(chunk("y".repeat(5000), 1000).every((c) => c.length <= 1000), "no chunk exceeds max");
assert.equal(chunk("").length, 0, "empty input yields nothing");
assert.ok(skip("jt-gpu") && skip(".git") && skip("node_modules"), "worktrees and junk are skipped");
assert.ok(!skip("joshuatree") && !skip("comfrey"), "real repos are kept");
// the open page: a file that can't be proven public is left out completely
const seen = build([{ source: "~/secret/diary.md", passages: 3 }, { source: "~/a/README.md", passages: 2 }],
  (s) => (s.includes("/a/") ? { project: "a", path: "README.md", url: "https://github.com/x", date: "2026-01-01" } : null));
assert.deepEqual(seen, { projects: [{ name: "a", kind: "tools", passages: 2, docs: [{ path: "README.md", url: "https://github.com/x", date: "2026-01-01", passages: 2 }] }] });
// connections: a two-way match beats a one-way match to something everyone matches
assert.deepEqual(rank({ a: ["hub", "b"], b: ["hub", "a"], c: ["hub"], hub: [] }).a, ["b", "hub"]);
// search: a passage with the word and the reranker's vote beats one that is only closer in meaning
const matches = ["plants and herbs", "other things", "comfrey roadmap"].map((text, i) => ({ score: 0.9 - i / 10, metadata: { text, source: text } }));
const env = {
  AI: { run: async (model) => (model.includes("reranker") ? { response: [{ id: 2, score: 0.9 }, { id: 0, score: 0.2 }, { id: 1, score: 0.1 }] } : { data: [[0]] }) },
  VEC: { query: async () => ({ matches }) },
};
const found = await callTool(env, "search_notes", { query: "comfrey", limit: 2 });
assert.deepEqual(found.results.map((r) => r.source), ["comfrey roadmap", "plants and herbs"]);
console.log("ok");
