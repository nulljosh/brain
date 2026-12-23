import assert from "node:assert";
import { chunk, skip } from "./ingest.mjs";
import { build, rank } from "./atlas.mjs";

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
console.log("ok");
