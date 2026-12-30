# FounderOS

## Your AI-powered command center for a one-person company

FounderOS brings the moving parts of a small business into one place: clients,
comms, social growth, finances, knowledge, and a roster of AI-assisted agents.
You set the direction; your departments and team work from the same operating
picture.

## Tech stack

FounderOS is a single Node.js app. There is no separate backend, database
server, or Docker setup to run.

| Layer | What it uses |
| --- | --- |
| Runtime | [Node.js](https://nodejs.org/en/download) 22 LTS (what CI runs), [npm](https://docs.npmjs.com) |
| Framework | [Next.js 14](https://nextjs.org/docs/14) (App Router), [React 18](https://react.dev), [TypeScript 5](https://www.typescriptlang.org) |
| Styling | [Tailwind CSS 3](https://v3.tailwindcss.com), [PostCSS](https://postcss.org), [Geist and Geist Mono](https://vercel.com/font) (bundled locally), [lucide-react](https://lucide.dev), [simple-icons](https://simpleicons.org) |
| Storage | [SQLite](https://sqlite.org) through [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3), kept in local files under `data/` (your workspace) and `demo-data/` (the demo company) |
| Validation | [zod](https://zod.dev) |
| Visuals | [d3-force](https://d3js.org/d3-force) for the knowledge graph |
| AI | [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) (`AI_GATEWAY_API_KEY`, the default) or OpenAI directly (`LLM_PROVIDER=openai`, `OPENAI_API_KEY`); `LLM_PROVIDER=stub` runs offline |
| Integrations | IMAP/SMTP ([imapflow](https://github.com/postalsys/imapflow), [nodemailer](https://nodemailer.com)), [Slack](https://docs.slack.dev), [Notion](https://developers.notion.com), [Stripe](https://docs.stripe.com), iCal ([node-ical](https://github.com/jens-maus/node-ical)), plus HTTP connectors for the rest |
| Tests and tooling | [Vitest](https://vitest.dev), [`tsc --noEmit`](https://www.typescriptlang.org/docs/handbook/compiler-options.html), [tsx](https://tsx.is) for scripts, [GitHub Actions](https://docs.github.com/actions) CI (typecheck and tests on every push) |

### Tools it works with

These are the services FounderOS is built around. Every one is optional: connect
it from **Integrations**, and until you do it shows as not configured.

| Area | Tools |
| --- | --- |
| AI and agents | [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) (agent and Wizard chat, [Claude](https://claude.com) models by default) or [OpenAI](https://platform.openai.com) directly, [Superset, now Paradev](https://paradev.com) (opens a coding or writing agent in its own workspace) |
| Memory | [Optimal Engine](https://github.com/Miosa-osa/OptimalEngine) through the [G-Brain CLI](https://github.com/garrytan/gbrain) (searchable knowledge base), [Obsidian](https://obsidian.md) (a local vault folder) |
| Inbox and calendar | Any IMAP/SMTP mailbox ([Gmail app passwords](https://support.google.com/accounts/answer/185833) work), [Google Calendar over CalDAV](https://developers.google.com/workspace/calendar/caldav/v2/guide), [Slack](https://slack.com), [WhatsApp](https://www.whatsapp.com) |
| Clients | [Notion](https://www.notion.com) |
| Money | [Stripe](https://stripe.com), [PayPal](https://www.paypal.com), [FanBasis, now Commas](https://commas.com), [Wise](https://wise.com) |
| Audience and growth | [Zernio](https://zernio.com) (social accounts and posting), [Beehiiv](https://www.beehiiv.com) (newsletter), [ManyChat](https://manychat.com) (Instagram DMs), [Meta Ads](https://www.facebook.com/business/ads) |
| Calls and voice | [Fathom](https://www.fathom.ai) (call notes), [Plaud](https://www.plaud.ai) (voice recorder), [Wispr Flow](https://wisprflow.ai) (dictation) |

WhatsApp and Wispr Flow read the apps' local data, so they need macOS.

### What you need to run and build it

**Required**

- **[Node.js 22 LTS](https://nodejs.org/en/download)** and **[npm](https://docs.npmjs.com)** (bundled with Node). CI runs on Node 22.
  Newer releases can crash `better-sqlite3` inside the test runner (seen on
  Node 24.20 as `Assertion failed: (env) != nullptr`), so use 22 if `npm test`
  fails that way.
- **[Git](https://git-scm.com)**, to clone the repo.
- **A C/C++ toolchain**, only if `better-sqlite3` has no prebuilt binary for
  your platform and has to compile during `npm ci` (see
  [node-gyp's setup notes](https://github.com/nodejs/node-gyp#installation)):
  - macOS: `xcode-select --install` ([Xcode Command Line Tools](https://developer.apple.com/xcode/resources/))
  - Debian/Ubuntu: `sudo apt install build-essential python3`
  - Windows: [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/) with the "Desktop development with C++"
    workload

That is all the demo needs. No API keys, accounts, or database server.

**Optional**

- **[Vercel AI Gateway](https://vercel.com/docs/ai-gateway) key** (`AI_GATEWAY_API_KEY`), to talk to agents. Or set `LLM_PROVIDER=openai` and `OPENAI_API_KEY` to call OpenAI directly (`LLM_MODEL` defaults to `gpt-4o`).
- **Credentials for the tools you connect** (email, Slack, Notion, Stripe, and
  others). See [Connect your tools](#connect-your-tools) and
  [`.env.example`](.env.example).
- **[Bun](https://bun.sh) and the [G-Brain CLI](https://github.com/garrytan/gbrain)**, for local knowledge search. See
  [Optional knowledge search](#optional-knowledge-search).

## Getting started

### Prerequisites

- [Node.js 22 LTS](https://nodejs.org/en/download)
- [npm](https://docs.npmjs.com)

You do not need API keys or external accounts to try the demo. See
[What you need to run and build it](#what-you-need-to-run-and-build-it) for the
full list.

### Clone the repo

```bash
git clone https://github.com/Bennettxai/FounderOS.git
cd FounderOS
```

### Install dependencies

```bash
npm ci
```

### Start FounderOS

```bash
npm run dev
```

Open [http://localhost:4100](http://localhost:4100). On first start, FounderOS
opens in demo mode with a fictional company, sample departments, agents, tasks,
brand deals, social accounts, campaigns, and knowledge. Demo content is built
under `demo-data/`; it never writes into your `data/` directory.

## What you can do

- **Run your business:** use the command center, client funnel, inbox, finances,
  and department workspaces to see what needs attention.
- **Work with agents:** review the agent roster, task lanes, run history, and
  conversations from the Agents board.
- **Grow your audience:** manage social accounts, campaigns, brand deals, and
  content workflows.
- **Keep company context close:** search your knowledge base and connect the
  tools your business already uses.

FounderOS is useful without integrations. Unconfigured connectors stay clearly
marked until you add credentials; the app does not pretend they are connected.

## Connect your tools

Open **Integrations** to configure the services you want to use, such as email,
[Slack](https://slack.com), [Notion](https://www.notion.com),
[WhatsApp](https://www.whatsapp.com), [Stripe](https://stripe.com),
[PayPal](https://www.paypal.com), [Beehiiv](https://www.beehiiv.com), or
[Zernio](https://zernio.com). Keep keys in
your local `.env.local` file; see [`.env.example`](.env.example) for supported
environment variables. Never commit credentials.

## Software Factory

`/software-factory` is a read-only lane board of software work. `/software-factory/map`
is the process map. Linear is the system of record. GitHub supplies open pull
requests and check-run status on the PR head commit. This release never merges,
deploys, or comments.

When `LINEAR_API_KEY` and `GITHUB_TOKEN` are both missing, the board shows
labelled example data. Add keys on **Settings** or **Integrations**:

```bash
LINEAR_API_KEY=                 # Linear personal API key, read is enough
GITHUB_TOKEN=                   # fine-grained token: pull requests and checks read
SOFTWARE_FACTORY_GITHUB_OWNER=  # GitHub user or org that owns the mapped repos
```

Projects, repo mapping, and Linear state mapping live in
`lib/software-factory/config.ts`. Defaults:

- Linear Backlog / Triage to Intake, Todo to Ticketing, In Progress to Build,
  In Review to Review, Done to Launch, Canceled hidden
- Labels `discovery`, `spec`, `qa`, `blocked`, `budget`, and `retro` override the state
- A draft PR, or an open PR whose checks are running or failing, moves to Verification / QA
- Passing checks on a ready PR move the card to Review
- Optional per-repo auto-merge with a 60-minute auto-revert is off

Default projects: Orbit Prism, FounderOS, Command Center, Contouron,
Inherent Light, Orbit Prism OS. Edit the typed config to add a repo or remap a
Linear project name.

## Content Factory calendar

The Content Factory board at `/content-factory` reads Howard's Notion **Content Database**. Share that database with the Notion integration, then set `NOTION_API_KEY` on Connections. The database ID defaults to `2e8c46a6-fe57-831e-918b-015078e765e1` and can be overridden with `CONTENT_FACTORY_DATABASE_ID`.

Property names default to the live calendar and can be overridden:

| Role | Default property | Env override |
| --- | --- | --- |
| Lane | `Stage` | `CONTENT_FACTORY_PROP_STAGE` |
| Fallback lane | `Status` | `CONTENT_FACTORY_PROP_STATUS` |
| Project (UI label) | `Brand` | `CONTENT_FACTORY_PROP_PROJECT` |
| Who is working | `Assignee`, then `Writer`, then `Design` | `CONTENT_FACTORY_PROP_ASSIGNEE`, `CONTENT_FACTORY_PROP_WRITER`, `CONTENT_FACTORY_PROP_DESIGN` |
| Channel | `Platform` (relation) | `CONTENT_FACTORY_PROP_PLATFORM` |
| Dates | `Post Date`, `Due Date` | `CONTENT_FACTORY_PROP_PUBLISH_DATE`, `CONTENT_FACTORY_PROP_DUE_DATE` |
| Links and notes | `Asset Link`, `Post Link`, `Notes` | matching `CONTENT_FACTORY_PROP_*` keys |
| Approval | `Howard Approved` | `CONTENT_FACTORY_PROP_HOWARD_APPROVED` |

Brand `Howard Vernon` is labelled **Howard Vernon Personal Brand** in the UI. If `Stage` is empty, Status maps as Idea/New to Ideas, Next to Strategy, Working/In progress to Writing, Filming to Howard records, Editing to Video edit, Scheduled to Howard approval, Published/Done to Published. `Won't do` is hidden. With no Notion key the board shows labelled example data and review writes stay off.

## Use your own business

In **Settings**, turn **Filming mode** off to leave the fictional demo company
and use your own workspace. Your `data/` directory starts blank. To have a fresh
install start in this mode, set:

```bash
GLADOS_DEFAULT_MODE=real
```

## Keep it local or set a password

On first run, FounderOS has no login and binds to `127.0.0.1`, so it is only
reachable from your computer. Before accessing it from another device, open
**Settings → Security** and set an operator password. FounderOS will then
require that password for app pages and API routes.

## Optional knowledge search

FounderOS can search a local markdown knowledge base with the
[G-Brain CLI](https://github.com/garrytan/gbrain). It installs with
[Bun](https://bun.sh):

```bash
bun install -g github:garrytan/gbrain
gbrain init --pglite --no-embedding
gbrain import /path/to/your/notes --no-embed
```

Set `GBRAIN_BIN` and `GBRAIN_STORE` in `.env.local`. The embedded store is
single-writer: use the CLI or a long-running `gbrain serve`, not both at once.

## Obsidian vault

FounderOS reads a local [Obsidian](https://obsidian.md) vault as a folder on
disk. It does not talk to the Obsidian app or to Obsidian Sync. Set an absolute
path in `.env.local` (a leading `~` is expanded):

```bash
OBSIDIAN_VAULT=/path/to/your/vault
# OBSIDIAN_INCLUDE_DOTDIRS=.agents
# OBSIDIAN_EXCLUDE=Private,drafts/*.md
```

Leave `OBSIDIAN_VAULT` unset and the Notes connector stays **not configured**.
A relative path, a missing folder, or a path that is not a folder is reported
the same way, with the reason in the connector detail. `/brain` shows that
status on the Notes vault row. There is no default vault path.

Folders whose names start with a dot are skipped unless listed in
`OBSIDIAN_INCLUDE_DOTDIRS` (comma-separated, include the dot, for example
`.agents`). `.git`, `.obsidian`, `.trash`, `node_modules`, and similar VCS
directories are always skipped, even if you list them.

The connector never reads secret files. The built-in deny-list always applies,
including inside an allow-listed dot-folder, and `OBSIDIAN_EXCLUDE` can only
add paths or patterns (a path segment, a `folder/prefix`, or a glob such as
`drafts/*.md`). It cannot turn the defaults off. Those defaults skip `.git`,
`.obsidian`, `node_modules`, `keys`, `drive-audit`, `gmail-cleanup`, anything
under `mcp/systeme/`, and file names matching `.env*`, `run.sh`, `token.json`,
`secrets.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.token`, `*credentials*.json`,
`id_rsa*`, and `id_ed25519*`. Symbolic links and files over 1 MB are skipped.

### Writing notes back

Write-back is off until both the vault and a folder inside it are set:

```bash
OBSIDIAN_VAULT=/path/to/your/vault
OBSIDIAN_WRITE_DIR=Second Brain
```

`OBSIDIAN_WRITE_DIR` is relative to the vault. An absolute path, a `..` segment, a dot-folder, or anything on the deny-list (including `OBSIDIAN_EXCLUDE`) turns write-back off. Notes are `.md` files inside that folder only. An existing file is left alone unless the save asks to overwrite it. The Second Brain form on `/brain`, and Save to Second Brain on a Wizard message, stay disabled with the reason while write-back is off. `POST /api/brain/notes` accepts requests from localhost only.

## Boards

**Boards** (Knowledge group in the sidebar, `/boards`) is an [Excalidraw](https://github.com/excalidraw/excalidraw) whiteboard for planning videos, with an AI agent beside the canvas. Boards are `.excalidraw.md` files in your Obsidian vault, in the format the [Obsidian Excalidraw plugin](https://github.com/zsviczian/obsidian-excalidraw-plugin) reads, so the same board opens in Obsidian.

```bash
OBSIDIAN_VAULT=/path/to/your/vault
# OBSIDIAN_BOARDS_DIR=boards   # relative to the vault; boards is the default
```

The folder follows the write-back rules: no absolute path, no `..`, no dot-folder, nothing on the deny-list or in `OBSIDIAN_EXCLUDE`, no symbolic links. Without a usable vault the page says why and stays off. Edits autosave about 1.5 seconds after you stop. If the file changed on disk since you opened it (for example you edited it in Obsidian), autosave stops and asks whether to reload or overwrite. Pasted images go to `<boards>/assets/`. FounderOS writes the drawing uncompressed and reads the plugin's compressed form too. The `/api/boards` routes accept requests from localhost only.

The agent panel uses the same AI provider as the Wizard (`LLM_PROVIDER`), with no extra service or key. It reads a short summary of the board and answers with small operations (add text, sticky, box, column, arrow; move; edit text; delete). The page checks them and applies them as one step, so Ctrl+Z (Cmd+Z) undoes the lot. Quick actions are **Plan a video**, **Tidy layout**, **Summarize board** and **Turn into script outline**. The last two return text you can save to the Second Brain. With `LLM_PROVIDER=stub`, quick actions use built-in templates and make no network call.

The agent follows `<boards>/_board-rules.md` from the vault when it exists, otherwise the built-in rules in [docs/board-rules.template.md](docs/board-rules.template.md). Copy that file into the vault to change them. [docs/BOARDS.md](docs/BOARDS.md) is the full how-to. Boards use Excalidraw (MIT) rather than tldraw because tldraw needs a licence key outside development.

## 3D Brain

The 3D Brain is a separate app on this machine (default `http://127.0.0.1:4640`). FounderOS talks to it from the server. The page at `localhost:4100` does not call it from the browser.

```bash
# HVOS_BRAIN_URL=http://127.0.0.1:4640
# HVOS_BRAIN_URL=off
# HVOS_BRAIN_EVENTS=on
```

Leave `HVOS_BRAIN_URL` unset and FounderOS uses `http://127.0.0.1:4640`. Set it to `off` to disable the link. Any URL that is not `http` on `127.0.0.1`, `localhost`, or `::1` is not configured. `/brain` shows **Connected** only after `GET /api/jarvis` succeeds. Otherwise it shows **Not connected** and the reason, with no stand-in graph or events.

The panel summarizes the graph (totals, sources, top hubs), lists recent events from the stream's hello catch-up, and Ask Jarvis posts to `POST /api/ask` through FounderOS (about 130 seconds before it gives up). FounderOS does not call `/api/run`.

`HVOS_BRAIN_EVENTS=on` posts a short label when a note is saved or the Wizard is asked, so it can show up in the city. The note body is not included. The post is skipped when the setting is off, and a failure never blocks the save or the Wizard reply.

## Direct OpenAI

`LLM_PROVIDER=gateway` (the default) sends agent and Wizard chat through the
Vercel AI Gateway and needs `AI_GATEWAY_API_KEY`. Set `LLM_PROVIDER=openai` and
`OPENAI_API_KEY` to call OpenAI with `@ai-sdk/openai` instead. `LLM_MODEL` is
the gateway id (`anthropic/claude-sonnet-5` when unset) or, for OpenAI, a model
id (`gpt-4o` when unset). `LLM_PROVIDER=stub` stays offline for tests and never
calls the network. The status card follows the provider you chose: no key for
that provider means **not configured**. A key for the other provider does not
count.

## Production build and SQLite

`npm run build` can fail with SQLite `disk I/O error` while generating pages.
That was a code bug, with an environmental twin.

`/lab-frames/[state]` is statically generated, so `next build` renders the root
layout on parallel workers. The layout reads the appearance cookie inside a
`try/catch`. Next signals "this route is dynamic" by throwing from `cookies()`,
and the catch was swallowing that signal, so rendering continued into `getDb()`.
On a fresh tree, `getDb()` builds the demo company by deleting `demo-data/` and
recreating `glados.db` in WAL mode. Two workers doing that at once delete the
database file out from under each other. SQLite then reports `disk I/O error`,
often from `PRAGMA journal_mode = WAL`.

The same error, without a race, means the database directory is not a normal
local disk: it is read-only, or it is a network filesystem that cannot create
WAL's shared-memory files. Keep `data/` and `demo-data/` on a writable local
disk. If WAL still cannot be enabled, FounderOS opens the file with the DELETE
journal instead of failing. `GLADOS_DB` can point that file at another local
path.

During `next build` the app no longer opens or rebuilds the on-disk database.
The demo store is built on the first real server start, one process at a time.

## Development

```bash
npm test
npm run typecheck
npm run build
```

Use `npm run preview` to build and serve a production-like review version. It
uses a separate `.next-preview` build directory, leaving the development
server's `.next` output alone.

## License

MIT. See [LICENSE](LICENSE).
