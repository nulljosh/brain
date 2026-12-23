<img src="icon.svg" width="80" alt="Brain icon">

![version](https://img.shields.io/badge/version-v2.0.0-blue) ![license](https://img.shields.io/badge/license-MIT-green)

Everything I've written down, in one place. See it as a map, or ask it a question and get an answer with sources.

Live: **https://brain.jaybulb.com**

<img src="screenshots/map.png" width="720" alt="The map: every project as a cluster of dots, coloured by kind">

## Features
- **The map.** Each dot is about a paragraph, each cluster is a project, and the colour says what kind. Faded dots are older. Point at a project to see which ones it's closest to, click it for its files.
- **Search.** Finds the right passage by meaning, not just by word.
- **Ask.** A model reads the best passages and writes a short answer, with its sources.
- **A Mac app.** The same map, native, with a sidebar. It opens offline on the last copy.
- **Works in Claude Code.** The same two tools over MCP.

It reads my Obsidian vault, my journal, the notes in `notes/`, and the docs in every repo. No model is trained. The notes stay the truth and the model only reads them.

The map is open to anyone. It shows only files that are already public on GitHub. Search needs a token, because the index covers my private notes too.

## Layout
- `notes/`: my public notes, in plain markdown. Start with `notes/master.md`.
- `public/`: the page, its fonts and its design tokens.
- `src/`: the Worker. `tools.ts` does the retrieval, `mcp.ts` speaks MCP, `index.ts` routes.
- `ingest.mjs`: splits the files into passages and sends only what changed.
- `atlas.mjs`: writes the map's data, including which projects are closest.
- `mac/`: the native Mac app. `cd mac && xcodegen && open Brain.xcodeproj`.
- `brand/`: the mark and the rules for using it.

## Endpoints
| | |
|---|---|
| `GET /` | the map, open |
| `GET /api/search?q=&limit=` | matching passages, word for word, with sources |
| `GET /api/ask?q=` | a written answer with sources. Slower, a model writes it |
| `POST /api/ingest` | re-index; body `{ chunks: [{ id, text, source }], delete?: [id] }` |
| `POST /mcp` | Model Context Protocol, same two tools |

## Use
```bash
sh scripts/sync.sh                                  # re-index after the notes change
env -u CLOUDFLARE_API_TOKEN npx wrangler deploy     # put the new map live
node test.mjs
```

Add it to Claude Code. `BRAIN_TOKEN` is in `.env.local`.
```bash
claude mcp add --scope user --transport http brain https://brain.jaybulb.com/mcp \
  --header "authorization: Bearer $BRAIN_TOKEN"
```

## Architecture

It runs on Cloudflare: a Worker, Vectorize for the index and Workers AI for the models.

<img src="architecture.svg" width="600" alt="Architecture diagram">
