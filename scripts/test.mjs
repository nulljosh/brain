import assert from "node:assert";
import { DatabaseSync } from "node:sqlite";
import { chunk, skip } from "./ingest.mjs";
import { build, rank } from "./atlas.mjs";
import { callTool, ingest } from "../src/tools.ts";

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
const texts = ["plants and herbs", "other things", "comfrey roadmap"];
const matches = texts.map((text, i) => ({ id: text, score: 0.9 - i / 10, metadata: { text, source: text } }));
const sql = new DatabaseSync(":memory:"); // D1 is SQLite, so the real queries run here
const env = {
  AI: {
    run: async (model, { query, contexts, text }) => (model.includes("reranker")
      ? { response: contexts.map((c, id) => ({ id, score: (c.text.includes(query) ? 0.9 : 0.2) - id / 100 })) }
      : { data: text.map(() => [0]) }),
  },
  VEC: { query: async () => ({ matches }), upsert: async () => {}, deleteByIds: async () => {} },
  DB: {
    prepare: (q) => ({ q, args: [], bind: (...args) => ({ q, args }) }),
    batch: async (list) => list.map(({ q, args }) => ({ results: sql.prepare(q).all(...args) })),
  },
};
const search = async (query, limit) => (await callTool(env, "search_notes", { query, limit })).results;
await ingest(env, texts.map((text) => ({ id: text, text, source: text })));
assert.deepEqual((await search("comfrey", 2)).map((r) => r.source), ["comfrey roadmap", "plants and herbs"]);
// a passage Vectorize did not return is still found by its words, and comes first
const tides = { id: "tides", text: "tocks tides", source: "tocks/roadmap.md" };
await ingest(env, [tides], [], true);
await ingest(env, [tides], [], true);
assert.deepEqual((await search("tocks", 1))[0], { source: "tocks/roadmap.md", score: null, text: "tocks tides" });
assert.equal((await search("tocks", 20)).length, 4, "sending a passage twice keeps one copy");
await ingest(env, [], ["tides"]);
assert.equal((await search("tocks", 20)).length, 3, "a deleted passage leaves the word index too");
assert.equal((await search("?!", 20)).length, 3, "a query with no words still searches by meaning");
console.log("ok");
