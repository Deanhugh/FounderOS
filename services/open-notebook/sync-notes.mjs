#!/usr/bin/env node
// Open Notebook -> HowardVernon2.0OS vault sync (one way, notes only).
// Writes every Open Notebook note as Markdown into <vault>/research/<notebook>/<note>.md
// with front matter. Files it wrote carry "source: open-notebook"; when a note is
// deleted in Open Notebook its file is removed on the next run. Hand-written files
// in research/ (README.md etc.) are never touched.
//
// Usage:  node sync-notes.mjs            # one pass
//         node sync-notes.mjs --watch    # pass every SYNC_INTERVAL_SEC (default 300)
// Env:    OPEN_NOTEBOOK_API (default http://127.0.0.1:5055)
//         RESEARCH_DIR      (default ~/Documents/GitHub/HowardVernon2.0OS/research)
//         OPEN_NOTEBOOK_PASSWORD is read from ./.env if set (sent as a Bearer token).
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const API = (process.env.OPEN_NOTEBOOK_API || "http://127.0.0.1:5055").replace(/\/$/, "");
const OUT = process.env.RESEARCH_DIR || path.join(os.homedir(), "Documents/GitHub/HowardVernon2.0OS/research");
const INTERVAL = Number(process.env.SYNC_INTERVAL_SEC || 300) * 1000;

function readPassword() {
  if (process.env.OPEN_NOTEBOOK_PASSWORD) return process.env.OPEN_NOTEBOOK_PASSWORD;
  try {
    const m = fs.readFileSync(path.join(here, ".env"), "utf8").match(/^OPEN_NOTEBOOK_PASSWORD=(.*)$/m);
    return m ? m[1].trim() : "";
  } catch { return ""; }
}
const PW = readPassword();

async function get(p) {
  const res = await fetch(API + p, { headers: PW ? { Authorization: "Bearer " + PW } : {} });
  if (!res.ok) throw new Error("GET " + p + " -> " + res.status);
  return res.json();
}

const slug = (s, fallback) =>
  (String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60)) || fallback;
const shortId = (id) => String(id).split(":").pop().slice(0, 8);
const yq = (s) => JSON.stringify(String(s ?? ""));

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".md") ? [p] : [];
  });
}

export async function syncOnce() {
  const notebooks = await get("/api/notebooks");
  const wanted = new Map(); // file path -> contents
  for (const nb of notebooks) {
    const notes = await get("/api/notes?notebook_id=" + encodeURIComponent(nb.id));
    const dir = path.join(OUT, slug(nb.name, "notebook-" + shortId(nb.id)));
    for (const listed of notes) {
      // The list endpoint can omit content; fetch the full note.
      const n = listed.content ? listed : await get("/api/notes/" + encodeURIComponent(listed.id));
      const file = path.join(dir, slug(n.title, "note") + "--" + shortId(n.id) + ".md");
      const body = [
        "---",
        "title: " + yq(n.title || "Untitled note"),
        "notebook: " + yq(nb.name),
        "note_type: " + yq(n.note_type || "human"),
        "created: " + yq(n.created),
        "updated: " + yq(n.updated),
        "open_notebook_id: " + yq(n.id),
        "open_notebook_notebook_id: " + yq(nb.id),
        "source: open-notebook",
        "---",
        "",
        "# " + (n.title || "Untitled note"),
        "",
        (n.content || "").trim(),
        "",
      ].join("\n");
      wanted.set(file, body);
    }
  }
  let written = 0, removed = 0;
  for (const [file, body] of wanted) {
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === body) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    written++;
  }
  for (const file of walk(OUT)) {
    if (wanted.has(file)) continue;
    const head = fs.readFileSync(file, "utf8").slice(0, 2000);
    if (/^source: open-notebook$/m.test(head)) {
      fs.unlinkSync(file);
      removed++;
      const d = path.dirname(file);
      if (d !== OUT && fs.readdirSync(d).length === 0) fs.rmdirSync(d);
    }
  }
  console.log(new Date().toISOString() + " sync: " + wanted.size + " notes, " + written + " written, " + removed + " removed -> " + OUT);
}

if (process.argv.includes("--watch")) {
  const loop = async () => {
    try { await syncOnce(); } catch (e) { console.error(new Date().toISOString() + " sync failed: " + e.message); }
    setTimeout(loop, INTERVAL);
  };
  loop();
} else {
  syncOnce().catch((e) => { console.error("sync failed: " + e.message); process.exit(1); });
}
