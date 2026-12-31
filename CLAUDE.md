# brain

My notes, and search over them. A Cloudflare Worker with an open page at brain.jaybulb.com and a bearer-gated `/api` and `/mcp`. Can be added to Claude Code as an MCP server, see the README.

- `src/index.ts` routes and auth gate, `src/tools.ts` search and ask, `src/mcp.ts` tool schema
- `public/index.html` is the page: one dot per passage, grouped by project, coloured by kind (`KINDS` in `scripts/atlas.mjs`), faded by age. No token, no input
- `scripts/atlas.mjs` writes `public/atlas.json` for it. It fails closed: only files on `origin/main` of a public repo go in, and the private count stays out too. Never loosen that. `near` comes from the live search, so run it after an ingest
- `mac/` is the SwiftUI app (xcodegen). `MapLayout` mirrors `layout()` in the page, so change both
- `scripts/ingest.mjs` indexes the vault, the journal's `_posts` and each repo's standard docs. It puts the file path in each passage and skips `jt-*`
- `public/tokens.css` is the only place colour, type and space are set. `brand/BRAND.md` has the rules
- Vectorize holds note chunks, D1 holds them again for keyword matching, Workers AI does embeddings and the answer. No model is trained; the notes stay the truth
- A change to the page or its data is live only after a deploy: `env -u CLOUDFLARE_API_TOKEN npx wrangler deploy`. Tests: `node --test scripts/test.mjs`
- The bearer token is a Worker secret. Never commit it

## Notes (merged in from the old notes repo, 2026-12-23)

- `notes/`: plain markdown. `notes/master.md` is the current state (projects, Ship Now). Edit in place, never stack "Updated" lines
- `ios/`: the notes app for iPhone and Mac, with a Watch app that carries the published notes offline (xcodegen). No store listing
- `scripts/sync.sh`: `notes/` -> Obsidian vault -> search index, one way. `/save` runs it
- `scripts/sync-reminders.sh`: Apple Reminders -> `notes/reminders.md` (local only)
- This repo is public: no money figures, family, health, legal, addresses, phone numbers or other people's details. `notes/reminders.md`, `attachments/` and `re/` stay local (gitignored)
- No frontmatter, no emojis, bullets over paragraphs. TODOs as `- [ ]`; prune done items

Docs live in `docs/`, scripts and the test in `scripts/`. Keep the root clear.
