#!/bin/sh
# notes/ -> Obsidian vault -> search index. One way only: this repo is public, the vault is not.
set -e
cd "$(dirname "$0")/.."
rsync -a --exclude .obsidian notes/ "$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/Code/notes/"
set -a; . ./.env.local; set +a
node scripts/ingest.mjs
node scripts/atlas.mjs   # the open page's data; goes live on the next deploy
