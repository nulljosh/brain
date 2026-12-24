// The tools, shared by functions of the REST surface (index.ts) and MCP (mcp.ts), so the
// two can never describe different behaviour. Same split as wordroot/src/lib/tools.js.

const EMBED = "@cf/baai/bge-base-en-v1.5";
const CHAT = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const RERANK = "@cf/baai/bge-reranker-base";
const POOL = 20; // passages to reorder; also the highest limit a search can ask for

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

// Indexes of the texts that share a word with the query, best first. A word few texts have counts for more.
function byKeyword(query: string, texts: string[]) {
  const sets = texts.map((t) => new Set(words(t)));
  const scores = texts.map(() => 0);
  for (const term of new Set(words(query))) {
    const found = sets.flatMap((s, i) => (s.has(term) ? [i] : []));
    for (const i of found) scores[i] += Math.log(texts.length / found.length);
  }
  return scores.flatMap((s, i) => (s > 0 ? [i] : [])).sort((a, b) => scores[b] - scores[a]);
}

// Reciprocal rank fusion: the three orders score on different scales, so only the places are added up.
function fuse(count: number, orders: number[][]) {
  const total = Array.from({ length: count }, () => 0);
  for (const order of orders) order.forEach((i, place) => (total[i] += 1 / (60 + place)));
  return total.map((_, i) => i).sort((a, b) => total[b] - total[a]);
}

async function retrieve(env: Env, query: string, limit: number) {
  const { data } = await env.AI.run(EMBED, { text: [query] });
  // Always fetch a full pool, so a passage further down can move up into a short list.
  const { matches } = await env.VEC.query(data[0], { topK: POOL, returnMetadata: true });
  if (!matches.length) return [];
  const texts: string[] = matches.map((m: any) => m.metadata.text);
  const { response } = await env.AI.run(RERANK, { query, contexts: texts.map((text) => ({ text })) });
  const order = fuse(matches.length, [
    matches.map((_: any, i: number) => i), // by meaning, as Vectorize returned them
    byKeyword(query, texts),
    [...response].sort((a: any, b: any) => b.score - a.score).map((r: any) => r.id),
  ]);
  // score stays the similarity from Vectorize, so it need not fall steadily down the list.
  return order.slice(0, limit).map((i) => ({
    source: matches[i].metadata.source,
    score: Number(matches[i].score.toFixed(3)),
    text: texts[i],
  }));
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

export async function ingest(env: Env, chunks: Chunk[], remove: string[] = []) {
  if (remove.length) {
    await env.VEC.deleteByIds(remove);
    if (!chunks.length) return { ok: true, deleted: remove.length };
  }
  if (!chunks.length) throw new ToolError("no chunks");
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
  TOKEN: string;
  ASSETS: Fetcher;
}
