import { describe, expect, test } from 'vitest';
import LZString from 'lz-string';
import { BOARD_FRONTMATTER, BoardFormatError, emptyScene, isBoardMarkdown, parseBoard, serializeBoard, type BoardScene } from '@/lib/boards/format';

const FENCE = '```';

function sample(): BoardScene {
  return {
    ...emptyScene(),
    elements: [
      { id: 'heading1', type: 'text', x: 10, y: 20, width: 200, height: 35, text: '#1 Why Obsidian', originalText: '#1 Why Obsidian', fontSize: 28 },
      { id: 'note2', type: 'text', x: 10, y: 80, width: 200, height: 50, text: 'line one\nline two', originalText: 'line one\nline two' },
      { id: 'tick3', type: 'text', x: 0, y: 0, width: 10, height: 10, text: 'has ' + FENCE + ' and a `tick', originalText: 'has ' + FENCE + ' and a `tick' },
      { id: 'frame4', type: 'frame', x: 0, y: 0, width: 520, height: 900, name: '#1 Why' },
      { id: 'gone5', type: 'text', x: 0, y: 0, text: 'deleted', originalText: 'deleted', isDeleted: true },
    ],
    appState: { viewBackgroundColor: '#ffffff', gridSize: null, selectedElementIds: { heading1: true }, collaborators: {} },
  };
}

describe('.excalidraw.md: the Obsidian Excalidraw plugin format', () => {
  test('frontmatter, sections and an uncompressed json drawing block, in the plugin order', () => {
    const md = serializeBoard(sample(), { abc123: 'boards/assets/abc123.png' });
    expect(md.startsWith(BOARD_FRONTMATTER)).toBe(true);
    expect(md).toMatch(/^---\n\nexcalidraw-plugin: parsed\ntags: \[excalidraw\]\n\n---\n/);
    const order = ['# Excalidraw Data', '## Text Elements', '## Embedded Files', '%%\n## Drawing\n' + FENCE + 'json\n'];
    const at = order.map((s) => md.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(md.endsWith('\n' + FENCE + '\n%%')).toBe(true);
    expect(md).toContain('#1 Why Obsidian ^heading1\n\n');
    expect(md).toContain('line one\nline two ^note2\n\n');
    expect(md).not.toContain('deleted ^gone5');
    expect(md).toContain('abc123: [[boards/assets/abc123.png]]\n');
    expect(isBoardMarkdown(md)).toBe(true);
  });

  test('round-trips elements; session appState is dropped; files stay out of the JSON', () => {
    const md = serializeBoard(sample(), { abc123: 'boards/assets/abc123.png' });
    const back = parseBoard(md);
    expect(back.compressed).toBe(false);
    expect(back.scene.elements).toEqual(sample().elements);
    expect(back.scene.appState).toEqual({ viewBackgroundColor: '#ffffff', gridSize: null });
    expect(back.scene.files).toEqual({});
    expect(back.embedded).toEqual({ abc123: 'boards/assets/abc123.png' });
    // serializing again is stable
    expect(serializeBoard(back.scene, back.embedded)).toBe(md);
  });

  test('a backtick fence inside text cannot end the drawing block', () => {
    const md = serializeBoard(sample());
    const drawing = md.slice(md.indexOf('## Drawing'));
    expect(drawing.split(FENCE).length).toBe(3); // one opening, one closing
    expect(parseBoard(md).scene.elements[2]!.text).toContain(FENCE);
  });

  test('reads the compressed-json form the plugin writes by default', () => {
    const json = JSON.stringify({ type: 'excalidraw', version: 2, source: 'obsidian', elements: sample().elements.slice(0, 1), appState: {}, files: {} });
    const packed = LZString.compressToBase64(json).match(/.{1,256}/g)!.join('\n\n');
    const md = BOARD_FRONTMATTER + '# Excalidraw Data\n\n## Text Elements\n#1 Why Obsidian ^heading1\n\n%%\n## Drawing\n' + FENCE + 'compressed-json\n' + packed + '\n' + FENCE + '\n%%';
    const back = parseBoard(md);
    expect(back.compressed).toBe(true);
    expect(back.scene.elements[0]!.text).toBe('#1 Why Obsidian');
  });

  test('text edited in the Text Elements section (in Obsidian) wins over the JSON', () => {
    const md = serializeBoard(sample()).replace('#1 Why Obsidian ^heading1', '#1 Why use Obsidian ^heading1');
    const el = parseBoard(md).scene.elements.find((e) => e.id === 'heading1')!;
    expect(el.text).toBe('#1 Why use Obsidian');
    expect(el.originalText).toBe('#1 Why use Obsidian');
  });

  test('embedded links with an alias or heading keep only the path', () => {
    const md = serializeBoard(sample()).replace('%%\n## Drawing', '## Embedded Files\nf1: [[Attachments/shot.png|shot]]\n\nf2: ![[shot 2.png#x]]\n\n%%\n## Drawing');
    expect(parseBoard(md).embedded).toEqual({ f1: 'Attachments/shot.png', f2: 'shot 2.png' });
  });

  test('plain notes and broken drawings are refused with a reason', () => {
    expect(() => parseBoard('# Just a note')).toThrow(BoardFormatError);
    expect(() => parseBoard(BOARD_FRONTMATTER + '# Excalidraw Data\n')).toThrow(/no ## Drawing/);
    expect(() => parseBoard(BOARD_FRONTMATTER + '%%\n## Drawing\n' + FENCE + 'json\n{not json}\n' + FENCE + '\n%%')).toThrow(/could not be read/);
  });
});
