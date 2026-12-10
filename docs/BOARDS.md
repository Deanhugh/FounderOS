---
summary: How to use Excalidraw Boards in FounderOS to plan and prepare YouTube and marketing videos, with the AI board agent.
updated: 2026-12-10
source: https://github.com/Deanhugh/FounderOS/blob/main/docs/BOARDS.md
---

# Excalidraw Boards

Boards are whiteboards for planning videos. Each board is one file in your Obsidian vault, so you can open the same board in FounderOS or in Obsidian. In FounderOS, an AI agent sits beside the board and can lay out a video plan, tidy it, summarize it, or turn it into a script outline.

We use Excalidraw, not tldraw. Excalidraw is free and open source (MIT). tldraw needs a licence key for anything beyond development use.

## Decks and boards

- **Board**: one `.excalidraw.md` file in the `boards` folder of your vault, for example `boards/Obsidian beginners guide.excalidraw.md`. One board per video works well.
- **Columns**: each section of the video is a wide column (an Excalidraw *frame*) with its number and name, for example `#1 Why Obsidian` and `#2 Set up`. Columns run left to right in recording order.
- **Headings**: each column starts with a highlighted heading.
- **Screenshots**: paste or drag screenshots into a column. They are saved as image files in `boards/assets/`.
- **Sticky notes**: talking points, B-roll ideas, calls to action and open questions.
- **Rules note**: `boards/_board-rules.md` holds your board preferences. The agent reads it every time.

## Opening Boards

1. Start the OS as usual ("launch the OS"), then open FounderOS at http://localhost:4100.
2. In the sidebar, under **Knowledge**, click **Boards**.
3. If the page says **Boards are off**, the vault isn't set. On the Mac, `.env.local` in FounderOS needs `OBSIDIAN_VAULT` (it's already set to your HowardVernon2.0OS vault). `OBSIDIAN_BOARDS_DIR` is optional and defaults to `boards`.

To hide Boards, go to **Settings**, then **Modules**, and switch it off. Nothing is deleted.

## Creating, renaming and deleting boards

- **Create**: type a name in the box at the top of the Boards page and press **New board**. The board opens straight away.
- **Open**: click a board's name in the list.
- **Rename**: press **Rename** on its row, type the new name, then press **Save**. A rename never replaces another board with the same name.
- **Delete**: press **Delete**, then confirm. The board file is removed from the vault. Its images stay in `boards/assets/`, in case another board uses them.
- **Back to the list**: press **Boards** at the top left of an open board.

Names can't contain `/` or start with a dot or `_`.

## How boards are saved

- Every change saves to the vault on its own, about 1.5 seconds after you stop drawing. The top right of the board shows **Unsaved changes**, **Saving…** or **Saved to vault**.
- The file uses the Obsidian Excalidraw plugin's format: frontmatter `excalidraw-plugin: parsed`, a `# Excalidraw Data` section with your text, and the drawing as JSON.
- FounderOS never quietly overwrites a board that changed on disk. If you edit it in Obsidian while it's open in FounderOS, autosave pauses and shows two buttons: **Reload from disk** (take the Obsidian version) or **Overwrite with my version**.

## Opening boards in Obsidian

Install the Excalidraw plugin once:

1. Open Obsidian, then **Settings**, then **Community plugins**.
2. If asked, turn on community plugins.
3. Press **Browse**, search for **Excalidraw** (by Zsolt Viczian), press **Install**, then **Enable**.

After that, any `.excalidraw.md` file in `boards/` opens as a drawing. If one opens as text, use the **More options** menu (three dots) and choose **Open as Excalidraw drawing**.

By default the plugin compresses the drawing when it saves. FounderOS reads compressed boards too, so this is fine.

## The AI agent panel

The panel on the right of an open board is the **Board agent**. It uses the same AI as the Wizard. There's no extra service or key, and no extra cost beyond your normal AI usage.

**Quick actions**

- **Plan a video**: type the topic in the box first (for example "Obsidian for beginners"), then press **Plan a video**. The agent adds one column per section, each with a highlighted heading, a screenshot slot and sticky notes. New columns go to the right of anything already on the board.
- **Tidy layout**: lines the columns up left to right, with even gaps and a shared top edge. It only moves things.
- **Summarize board**: writes a short summary of the board.
- **Turn into script outline**: writes a script outline with one heading per column, in order.

The summary and the outline appear in the panel with a **Save to Second Brain** button. Saved notes go to your Second Brain folder (`founderos-notes`).

**Example prompts** (type them and press **Send**, or Ctrl+Enter / Cmd+Enter):

- "Add three sticky notes under #2 Set up: install Obsidian, create a vault, turn on the Excalidraw plugin."
- "Rename the first column to #1 Why Obsidian beats Notion."
- "Add a pink sticky in #4 with the open question: which sync option do we show?"
- "Draw an arrow from the #3 heading to the #4 heading."
- "Delete the empty screenshot box in #5."

**How changes work**

- The agent never redraws the whole board. It sends back small changes (add text, sticky, box, column or arrow; move; edit text; delete). FounderOS checks each one before applying it.
- All the changes from one answer land as a single step, so **Ctrl+Z** (or **Cmd+Z** on the Mac) undoes them together.
- Anything that doesn't fit the board (for example an element that no longer exists) is skipped, and the panel says how many were skipped.
- The agent reads the board's text, columns and positions. It does not look at the pixels of screenshots.

## Board preferences: `_board-rules.md`

The agent follows `boards/_board-rules.md` in your vault. Until that file exists, it uses the built-in rules, which are in `docs/board-rules.template.md` in the FounderOS repo. To make your own:

1. Copy `docs/board-rules.template.md` to `boards/_board-rules.md` in the vault.
2. Edit it in Obsidian. Plain bullet points work best.
3. Your rules apply from the agent's next answer. The panel says **Following _board-rules.md from your vault** when the file is being used.

The built-in rules cover:

- The video-planning layout: columns left to right, numbered, each with a highlighted heading, then a screenshot slot and sticky notes.
- Orbit Prism branding: clean and simple, few colours, short lines, no emojis. Inter is the brand font. Excalidraw doesn't include Inter, so the board uses its clean sans font (Nunito).
- Editing manners: don't move what you placed unless you ask, change only what's named, and put new work to the right.

## Worked examples

**1. Plan a new video from scratch**

1. On the Boards page, create a board called `Obsidian beginners guide`.
2. In the agent box, type `Obsidian for beginners` and press **Plan a video**.
3. Five columns appear: `#1 Why Obsidian for beginners`, `#2 Set up`, `#3 Walkthrough`, `#4 Results` and `#5 Next steps`.
4. Paste your screenshots into the grey **Screenshot** boxes and edit the sticky notes.

**2. Tighten an existing board**

1. Open the board and drag a few columns around while you think.
2. Press **Tidy layout** to line them back up.
3. Ask: "Add a green call-to-action sticky at the bottom of #5: link to the free template."

**3. From board to script**

1. When the board is done, press **Turn into script outline**.
2. Read the outline in the panel and press **Save to Second Brain**.
3. The outline is now a note in `founderos-notes` that you can open in Obsidian and turn into the full script.

## Troubleshooting

- **"Boards are off"**: `OBSIDIAN_VAULT` isn't set, isn't an absolute path, or the folder is missing. Or `OBSIDIAN_BOARDS_DIR` is invalid: it can't be an absolute path, contain `..`, start with a dot, or be on the deny-list. Fix `.env.local` and restart FounderOS.
- **"This board changed on disk since you opened it"**: the file was edited elsewhere, for example in Obsidian. Choose **Reload from disk** or **Overwrite with my version**.
- **The agent says it's the offline stub**: FounderOS is running with `LLM_PROVIDER=stub`. Quick actions use built-in templates, and free-form requests need `LLM_PROVIDER` set to `gateway` or `openai` with its key on the Settings page.
- **The agent returns an error**: check the AI key on the Settings page. Boards use the same provider as the Wizard.
- **"Skipped N" after an answer**: some of the agent's changes pointed at things not on the board. Ask again, naming the column or note.
- **An image is missing**: the board links an image that isn't in the vault, or isn't a png, jpg, gif or webp. FounderOS looks in the linked path, next to the board, and in `boards/assets/`.
- **The board opens as text in Obsidian**: install and enable the Excalidraw plugin (see above), then use **Open as Excalidraw drawing**.
- **Save to Second Brain is greyed out**: write-back is off. It needs `OBSIDIAN_WRITE_DIR` (on the Mac it's `founderos-notes`).
