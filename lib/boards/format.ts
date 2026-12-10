/**
 * Boards: the .excalidraw.md file format the Obsidian Excalidraw plugin
 * (zsviczian/obsidian-excalidraw-plugin) reads. Pure and client-safe.
 *
 * A board file is markdown:
 *
 *   ---
 *
 *   excalidraw-plugin: parsed
 *   tags: [excalidraw]
 *
 *   ---
 *   ==⚠  Switch to EXCALIDRAW VIEW ... ==
 *
 *
 *   # Excalidraw Data
 *
 *   ## Text Elements
 *   <text> ^<element id>
 *
 *   ## Embedded Files
 *   <file id>: [[<vault path to the image>]]
 *
 *   %%
 *   ## Drawing
 *   ```json
 *   { "type": "excalidraw", "version": 2, "elements": [...], "appState": {...}, "files": {} }
 *   ```
 *   %%
 *
 * FounderOS writes the drawing uncompressed. The plugin compresses on its own
 * save by default (```compressed-json, LZString base64), so the parser reads
 * both. Images are kept as files in the vault and linked under Embedded Files,
 * the way the plugin stores them; the scene's own "files" map is left empty.
 */
import LZString from 'lz-string';

export const BOARD_EXT = '.excalidraw.md';
export const BOARD_SOURCE = 'https://github.com/Deanhugh/FounderOS';

/** The plugin's FRONTMATTER constant (src/constants/constants.ts), byte for byte. */
export const BOARD_FRONTMATTER = [
  '---',
  '',
  'excalidraw-plugin: parsed',
  'tags: [excalidraw]',
  '',
  '---',
  "==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠== You can decompress Drawing data with the command palette: 'Decompress current Excalidraw file'. For more info check in plugin settings under 'Saving'",
  '',
  '',
].join('\n');

/** A scene element, loosely typed so this file needs no Excalidraw import. */
export type BoardElement = {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  isDeleted?: boolean;
  text?: string;
  originalText?: string;
  containerId?: string | null;
  frameId?: string | null;
  name?: string | null;
  fileId?: string | null;
  [key: string]: unknown;
};

export type BoardFile = { id: string; mimeType: string; dataURL: string; created?: number; lastRetrieved?: number };

export type BoardScene = {
  type: 'excalidraw';
  version: number;
  source: string;
  elements: BoardElement[];
  appState: Record<string, unknown>;
  files: Record<string, BoardFile>;
};

/** appState keys worth keeping in a file. Everything else is session state (selection, collaborators, scroll). */
export const SAVED_APPSTATE_KEYS = ['viewBackgroundColor', 'gridSize', 'gridStep', 'gridModeEnabled', 'theme', 'currentItemFontFamily', 'currentItemStrokeColor', 'currentItemBackgroundColor'] as const;

export function pickAppState(appState: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!appState) return out;
  for (const key of SAVED_APPSTATE_KEYS) {
    const v = appState[key];
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[key] = v;
  }
  return out;
}

export function emptyScene(): BoardScene {
  return { type: 'excalidraw', version: 2, source: BOARD_SOURCE, elements: [], appState: { viewBackgroundColor: '#ffffff', gridSize: null }, files: {} };
}

export class BoardFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BoardFormatError';
  }
}

/** A plain, unique block id the plugin accepts after "^". Excalidraw ids are nanoid-style. */
const BLOCK_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Image file ids: Excalidraw uses a 40-char hex SHA-1; the plugin a 40-char hex id. */
export const FILE_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** JSON with every backtick escaped, so a text element can never close the code fence. */
export function sceneJson(scene: BoardScene): string {
  const body = {
    type: 'excalidraw',
    version: scene.version ?? 2,
    source: scene.source || BOARD_SOURCE,
    elements: scene.elements,
    appState: pickAppState(scene.appState),
    files: {},
  };
  return JSON.stringify(body, null, '\t').replace(/`/g, '\\u0060');
}

/** One line per live text element, as the plugin writes it: raw text, a space, then ^id. */
function textElementsSection(elements: BoardElement[]): string {
  let out = '';
  for (const el of elements) {
    if (el.type !== 'text' || el.isDeleted || !BLOCK_ID.test(el.id)) continue;
    const raw = typeof el.originalText === 'string' ? el.originalText : typeof el.text === 'string' ? el.text : '';
    if (!raw.trim()) continue;
    out += raw.replace(/\r/g, '') + ' ^' + el.id + '\n\n';
  }
  return out;
}

/** Build the .excalidraw.md text. embedded maps file id -> vault-relative image path. */
export function serializeBoard(scene: BoardScene, embedded: Record<string, string> = {}): string {
  let md = BOARD_FRONTMATTER;
  md += '# Excalidraw Data\n\n## Text Elements\n';
  md += textElementsSection(scene.elements);
  const ids = Object.keys(embedded).filter((id) => FILE_ID.test(id) && embedded[id]);
  if (ids.length > 0) {
    md += '## Embedded Files\n';
    for (const id of ids) md += id + ': [[' + embedded[id]!.replace(/[\[\]\n]/g, '') + ']]\n\n';
  }
  md += '%%\n## Drawing\n```json\n' + sceneJson(scene) + '\n```\n%%';
  return md;
}

// The plugin's own expressions (src/shared/excalidrawMarkdownParsing.ts).
const DRAWING_REG = /\n##? Drawing\n[^`]*(```json\n)([\s\S]*?)```\n/m;
const DRAWING_COMPRESSED_REG = /(\n##? Drawing\n[^`]*(?:```compressed-json\n))([\s\S]*?)(```\n)/m;
const EMBEDDED_VAULT_FILE_REG = /([\w\d]*):\s*!?\[\[([^\]]*)]]\s*(\{[^}]*})?\n/gm;

export type ParsedBoard = {
  scene: BoardScene;
  /** file id -> link text exactly as written (without the [[ ]] and any |alias or #heading). */
  embedded: Record<string, string>;
  compressed: boolean;
};

/** Is this markdown an Excalidraw plugin file? */
export function isBoardMarkdown(md: string): boolean {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md);
  return !!fm && /(^|\n)excalidraw-plugin:\s*\S+/.test(fm[1]!);
}

function sectionBetween(md: string, heading: string): string | null {
  const start = md.indexOf('\n' + heading + '\n');
  if (start < 0) return null;
  const from = start + heading.length + 2;
  const rest = md.slice(from);
  const next = rest.search(/\n(##? [^\n]+|%%)\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

/** Text Elements section: "<text> ^<id>" blocks separated by a blank line. */
export function parseTextElements(md: string): Record<string, string> {
  const section = sectionBetween(md, '## Text Elements');
  const out: Record<string, string> = {};
  if (!section) return out;
  const re = /([\s\S]*?) \^([A-Za-z0-9_-]{1,64})\n(?:\n|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(section + '\n'))) {
    const text = m[1]!.replace(/^\n+/, '');
    out[m[2]!] = text;
  }
  return out;
}

export function parseBoard(md: string): ParsedBoard {
  const text = md.replace(/\r\n/g, '\n');
  if (!isBoardMarkdown(text)) throw new BoardFormatError('This file is not an Excalidraw board (no excalidraw-plugin frontmatter).');
  let json: string | null = null;
  let compressed = false;
  const plain = DRAWING_REG.exec(text);
  if (plain) json = plain[2]!;
  else {
    const packed = DRAWING_COMPRESSED_REG.exec(text);
    if (packed) {
      compressed = true;
      json = LZString.decompressFromBase64(packed[2]!.replace(/[\n\r]/g, '')) || null;
      if (!json) throw new BoardFormatError('The compressed drawing could not be decompressed.');
    }
  }
  if (json === null) throw new BoardFormatError('The board has no ## Drawing section.');
  let raw: unknown;
  try {
    raw = JSON.parse(json.slice(0, json.lastIndexOf('}') + 1));
  } catch {
    throw new BoardFormatError('The drawing JSON could not be read.');
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { elements?: unknown }).elements)) {
    throw new BoardFormatError('The drawing has no elements list.');
  }
  const obj = raw as { version?: unknown; source?: unknown; elements: unknown[]; appState?: unknown };
  const elements = obj.elements.filter(
    (e): e is BoardElement =>
      !!e && typeof e === 'object' && typeof (e as BoardElement).id === 'string' && typeof (e as BoardElement).type === 'string',
  );

  // The plugin treats the Text Elements section as the source of truth for text.
  const texts = parseTextElements(text);
  for (const el of elements) {
    const t = texts[el.id];
    if (el.type === 'text' && typeof t === 'string' && t !== el.originalText) {
      el.originalText = t;
      el.text = t;
      if ('rawText' in el) el.rawText = t;
    }
  }

  const embedded: Record<string, string> = {};
  const embSection = sectionBetween(text, '## Embedded Files');
  if (embSection) {
    for (const m of (embSection + '\n').matchAll(EMBEDDED_VAULT_FILE_REG)) {
      const id = m[1]!;
      const link = m[2]!.split('|')[0]!.split('#')[0]!.trim();
      if (FILE_ID.test(id) && link) embedded[id] = link;
    }
  }

  return {
    scene: {
      type: 'excalidraw',
      version: typeof obj.version === 'number' ? obj.version : 2,
      source: typeof obj.source === 'string' ? obj.source : BOARD_SOURCE,
      elements,
      appState: pickAppState(obj.appState && typeof obj.appState === 'object' ? (obj.appState as Record<string, unknown>) : {}),
      files: {},
    },
    embedded,
    compressed,
  };
}
