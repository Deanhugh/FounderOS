# Research: Open Notebook

The FounderOS **Research** view (sidebar → Knowledge → Research, route `/research`) embeds
[Open Notebook](https://github.com/lfnovo/open-notebook) (MIT), a local NotebookLM-style
research app. Everything runs on this Mac: no paid API keys, no cloud models.

| Piece | Where |
| --- | --- |
| Web UI | http://localhost:8502 (bound to 127.0.0.1 only) |
| REST API | http://127.0.0.1:5055 (bound to 127.0.0.1 only) |
| Database | SurrealDB container, no host port |
| Data | `ON_DATA_DIR` from `.env` (default here: `~/OpenNotebookData`), outside the repo |
| Models | Host Ollama via `host.docker.internal:11434`: `qwen3:8b` (chat, transformations, tools) and `nomic-embed-text` (embeddings) |
| Notes sync | `sync-notes.mjs` → `~/Documents/GitHub/HowardVernon2.0OS/research/` |

## Files

- `docker-compose.yml`: the two services, local-only ports.
- `.env.example`: the variables. The real `.env` (encryption key, DB password, data dir) is
  gitignored and generated on the machine; never commit it or paste its values.
- `sync-notes.mjs`: one-way Open Notebook → vault Markdown sync (no dependencies, Node 22).

## Start / stop

`launch-os.command` ("launch the OS") does all of this in the background: it makes sure Ollama is
serving, starts Docker Desktop if needed, runs `docker compose up -d` here if the API is down, and
starts the sync watcher. By hand:

```bash
cd services/open-notebook
docker compose up -d        # start
docker compose ps           # status
docker compose stop         # stop (data kept)
```

## First-time setup on a new machine

1. `cp .env.example .env` and fill `OPEN_NOTEBOOK_ENCRYPTION_KEY` and `SURREAL_PASSWORD` with
   `openssl rand -hex 32` output, and set `ON_DATA_DIR`.
2. `ollama pull qwen3:8b && ollama pull nomic-embed-text`
3. `docker compose up -d`
4. In the UI: Manage → Models, add an Ollama credential with base URL
   `http://host.docker.internal:11434`, register both models and set them as defaults.

## Notes sync

`node sync-notes.mjs` runs one pass; `node sync-notes.mjs --watch` runs every 5 minutes
(`SYNC_INTERVAL_SEC` to change). Each note becomes
`research/<notebook>/<note-title>--<id>.md` with front matter (`source: open-notebook`). When a note
is deleted in Open Notebook its file is removed on the next pass. Files in `research/` without
that front matter (e.g. `README.md`) are never touched. Sync is one way: edits made to the
Markdown files are overwritten when the note changes in Open Notebook. Log: `/tmp/open-notebook-sync.log`.
