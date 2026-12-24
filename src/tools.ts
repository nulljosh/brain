// The tools, shared by functions of the REST surface (index.ts) and MCP (mcp.ts), so the
// two can never describe different behaviour. Same split as wordroot/src/lib/tools.js.

const EMBED = "@cf/baai/bge-base-en-v1.5";
const CHAT = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const RERANK = "@cf/baai/bge-reranker-base";
const POOL = 20; // passages each way of searching brings in; also the highest limit a search can ask for
// Every passage again, as words. Vectorize only finds by meaning. Made on first use, so there is no migration to run.
const TABLE = "CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(id UNINDEXED, source UNINDEXED, text)";

const SYSTEM = `You are Joshua's second brain. You know his projects, roadmaps and notes.
Answer only from the CONTEXT below. If it isn't there, say you don't know.
Be terse: lead with the answer in 1-3 lines. No preamble, no bullet walls.

CONTEXT:
`;

export class ToolError extends Error {}

export const TOOLS = [
  {
    name: "search_notes",
    description:
      "Search Joshua's notes, project roadmaps and wiki. Returns the matching passages verbatim with their source files. Use this when you want to read the source yourself.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for." },
        limit: { type: "number", description: "Passages to return, 1-20. Default 6." },
      },
      required: ["query"],
    },
  },
  {
    name: "ask_notes",
    description:
      "Ask a question about Joshua's projects and get a written answer with sources. Slower than search_notes because a model writes the answer.",
    inputSchema: {
      type: "object",
      properties: { question: { type: "string" } },
      required: ["question"],
    },
  },
] as const;

export const TOOL_NAMES = TOOLS.map((t) => t.name);

const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

// Passages from the whole index that share a word with the query, best first. A word few passages have counts for more.
async function byKeyword(env: Env, query: string): Promise<Chunk[]> {
  const terms = [...new Set(words(query))];
  if (!terms.length) return [];
  const [, { results }] = await env.DB.batch([
    env.DB.prepare(TABLE),
    env.DB.prepare("SELECT id, source, text FROM passages WHERE passages MATCH ? ORDER BY rank LIMIT ?")
      .bind(terms.map((t) => `"${t}"`).join(" OR "), POOL),
  ]);
  return results;
}

// Reciprocal rank fusion: the three orders score on different scales, so only the places are added up.
// A passage missing from an order counts as just past its end, so being found one way only is not fatal.
function fuse(count: number, orders: number[][]) {
  const total = Array.from({ length: count }, (_, i) =>
    orders.reduce((sum, order) => sum + 1 / (60 + (order.includes(i) ? order.indexOf(i) : POOL)), 0));
  return total.map((_, i) => i).sort((a, b) => total[b] - total[a]);
}

async function retrieve(env: Env, query: string, limit: number) {
  const { data } = await env.AI.run(EMBED, { text: [query] });
  // Always fetch a full pool, so a passage further down can move up into a short list.
  const [{ matches }, keyword] = await Promise.all([
    env.VEC.query(data[0], { topK: POOL, returnMetadata: true }),
    byKeyword(env, query),
  ]);
  const near = new Set(matches.map((m: any) => m.id));
  const pool: { id: string; source: string; text: string; score: number | null }[] = [
    ...matches.map((m: any) => ({ id: m.id, source: m.metadata.source, text: m.metadata.text, score: Number(m.score.toFixed(3)) })),
    ...keyword.filter((k) => !near.has(k.id)).map((k) => ({ ...k, score: null })),
  ];
  if (!pool.length) return [];
  const { response } = await env.AI.run(RERANK, { query, contexts: pool.map(({ text }) => ({ text })) });
  const order = fuse(pool.length, [
    matches.map((_: any, i: number) => i), // by meaning, as Vectorize returned them
    keyword.map((k) => pool.findIndex((p) => p.id === k.id)),
    [...response].sort((a: any, b: any) => b.score - a.score).map((r: any) => r.id),
  ]);
  // score stays the similarity from Vectorize, so it need not fall steadily down the list. It is null
  // for a passage only its words brought in.
  return order.slice(0, limit).map((i) => ({ source: pool[i].source, score: pool[i].score, text: pool[i].text }));
}

export async function callTool(env: Env, name: string, args: Record<string, any>) {
  if (name === "search_notes") {
    const query = String(args.query ?? "").trim();
    if (!query) throw new ToolError("query is required.");
    // Clamped rather than rejected: an agent guessing limit:100 should get results, not a lecture.
    const limit = Math.min(Math.max(Number(args.limit) || 6, 1), POOL);
    return { query, results: await retrieve(env, query, limit) };
  }

  if (name === "ask_notes") {
    const question = String(args.question ?? "").trim();
    if (!question) throw new ToolError("question is required.");
    const results = await retrieve(env, question, 6);
    const context = results.map((r) => `# ${r.source}\n${r.text}`).join("\n\n---\n\n");
    const res = await env.AI.run(CHAT, {
      messages: [
        { role: "system", content: SYSTEM + context },
        { role: "user", content: question },
      ],
    });
    return { question, answer: res.response, sources: [...new Set(results.map((r) => r.source))] };
  }

  return null; // unknown tool; the callers turn this into their own shape of error
}

// Lists go in as one JSON value each, because D1 allows only 100 bound values per statement.
async function saveWords(env: Env, chunks: Chunk[], remove: string[]) {
  await env.DB.batch([
    env.DB.prepare(TABLE),
    env.DB.prepare("DELETE FROM passages WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify([...remove, ...chunks.map((c) => c.id)])),
    env.DB.prepare("INSERT INTO passages (id, source, text) SELECT DISTINCT value ->> 'id', value ->> 'source', value ->> 'text' FROM json_each(?)")
      .bind(JSON.stringify(chunks)),
  ]);
}

// wordsOnly fills the word index for passages that already have embeddings, without paying for those again.
export async function ingest(env: Env, chunks: Chunk[], remove: string[] = [], wordsOnly = false) {
  if (!chunks.length && !remove.length) throw new ToolError("no chunks");
  await saveWords(env, chunks, remove);
  if (remove.length) {
    await env.VEC.deleteByIds(remove);
    if (!chunks.length) return { ok: true, deleted: remove.length };
  }
  if (wordsOnly) return { ok: true, count: chunks.length };
  const { data } = await env.AI.run(EMBED, { text: chunks.map((c) => c.text) });
  await env.VEC.upsert(
    data.map((values: number[], i: number) => ({
      id: chunks[i].id,
      values,
      // Vectorize caps metadata per vector; 9k leaves room for the source path.
      metadata: { text: chunks[i].text.slice(0, 9000), source: chunks[i].source },
    })),
  );
  return { ok: true, count: data.length };
}

export type Chunk = { id: string; text: string; source: string };
export interface Env {
  AI: any;
  VEC: any;
  DB: any;
  TOKEN: string;
  ASSETS: Fetcher;
}
