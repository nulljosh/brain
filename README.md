<img src="icon.svg" width="80" alt="Brain icon">

![version](https://img.shields.io/badge/version-v2.0.0-blue) ![license](https://img.shields.io/badge/license-MIT-green)

Everything I've written down, in one place. See it as a map, or ask it a question and get an answer with sources.

Live: **https://brain.jaybulb.com**

<img src="screenshots/map.gif" width="720" alt="The map filling in dot by dot, then lines running from each project to its closest neighbours">

## How it works
<img src="screenshots/ask.gif" width="720" alt="A question about Comfrey, the four files it found, and the answer">

[Watch the whole video](docs/how-it-works.mp4). It's 36 seconds, with real results.

1. **These are my notes.** Every dot is about a paragraph.
2. **An AI has never read them.** Ask it "What is next for Comfrey?" and it can only guess.
3. **So Brain looks first.** It finds the paragraphs closest in meaning to the question.
4. **Then the AI reads those and answers.** That's retrieval-augmented generation, or RAG. An open-book exam.
5. **It works.** Asked what's next for 66 projects, it put the right one first 57 times and in the top six every time.
6. **It shows how projects connect.** Two are linked when a search for one brings back the other.

The big fix was small: each paragraph now carries its file's path. A roadmap line rarely names its own project, so before that, the Comfrey question found nothing about Comfrey. Anthropic calls the idea [contextual retrieval](https://www.anthropic.com/engineering/contextual-retrieval) and measured 35% fewer failed lookups from it.

## Features
**The map.** Each dot is about a paragraph, each cluster is a project, and the colour says what kind. Faded dots are older. Point at a project to see which ones it's closest to.

**Every project.** Click one for its files and its neighbours, then hop from one to the next.

<img src="screenshots/project.gif" width="720" alt="Opening a project, then jumping to the ones closest to it">

**Search and ask.** Search finds the right passage by meaning, not just by word. Ask has a model read the best passages and write a short answer, with its sources. Both work in Claude Code over MCP.

**A Mac app.** The same map, native, with a sidebar. It opens offline on the last copy.

**A nice footer.** The same dots, turning, with dither and scanlines.

<img src="screenshots/footer.gif" width="720" alt="The footer: a slowly turning spiral of coloured dots, dithered into pixels">

It reads my Obsidian vault, my journal, the notes in `notes/`, and the docs in every repo. No model is trained. The notes stay the truth and the model only reads them.

The map is open to anyone. It shows only files that are already public on GitHub. Search needs a token, because the index covers my private notes too.

## Layout
- `notes/`: my public notes, in plain markdown. Start with `notes/master.md`.
- `public/`: the page, its fonts and its design tokens.
- `src/`: the Worker. `tools.ts` does the retrieval, `mcp.ts` speaks MCP, `index.ts` routes.
- `scripts/ingest.mjs`: splits the files into passages and sends only what changed.
- `scripts/atlas.mjs`: writes the map's data, including which projects are closest.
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
node scripts/test.mjs
```

Add it to Claude Code, from this folder. `BRAIN_TOKEN` is in `.env.local`, which is not in git, so copy that file to a new Mac first.
```bash
. ./.env.local
claude mcp add --scope user --transport http brain https://brain.jaybulb.com/mcp \
  --header "authorization: Bearer $BRAIN_TOKEN"
```

## Architecture

It runs on Cloudflare: a Worker, Vectorize for the index and Workers AI for the models.

<img src="docs/architecture.svg" width="600" alt="Architecture diagram">
