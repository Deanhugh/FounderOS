import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  boardFilename,
  boardsStatus,
  BoardError,
  createBoard,
  deleteBoard,
  listBoards,
  readBoard,
  readBoardRules,
  renameBoard,
  saveBoard,
} from '@/lib/boards/store';
import { DEFAULT_BOARD_RULES } from '@/lib/boards/agent';
import { emptyScene, type BoardScene } from '@/lib/boards/format';

let vault: string;
const env = (extra: Record<string, string> = {}) => ({ OBSIDIAN_VAULT: vault, ...extra }) as unknown as NodeJS.ProcessEnv;

beforeEach(() => {
  vault = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-vault-'));
});
afterEach(() => {
  fs.rmSync(vault, { recursive: true, force: true });
});

const scene = (texts: string[]): BoardScene => ({
  ...emptyScene(),
  elements: texts.map((t, i) => ({ id: 'el' + i, type: 'text', x: i * 10, y: 0, width: 50, height: 20, text: t, originalText: t })),
});

describe('boards: folder setting and path safety', () => {
  test('off with the reason when the vault is not set, relative, or missing', () => {
    expect(boardsStatus({} as unknown as NodeJS.ProcessEnv)).toMatchObject({ enabled: false, state: 'not_configured' });
    expect(boardsStatus({ OBSIDIAN_VAULT: 'relative/vault' } as unknown as NodeJS.ProcessEnv).enabled).toBe(false);
    expect(boardsStatus({ OBSIDIAN_VAULT: path.join(vault, 'nope') } as unknown as NodeJS.ProcessEnv).enabled).toBe(false);
  });

  test('defaults to boards/ and never reports an absolute path', () => {
    const s = boardsStatus(env());
    expect(s).toMatchObject({ enabled: true, boardsDir: 'boards' });
    expect(JSON.stringify(s)).not.toContain(vault);
    expect(boardsStatus(env({ OBSIDIAN_BOARDS_DIR: 'Planning/Video boards' })).boardsDir).toBe('Planning/Video boards');
  });

  test.each([
    ['/etc'],
    ['~/boards'],
    ['../outside'],
    ['boards/../..'],
    ['.obsidian'],
    ['.hidden/boards'],
    ['keys'],
    ['mcp/systeme'],
    ['C:/boards'],
    ['boards%2f..'],
  ])('OBSIDIAN_BOARDS_DIR=%s turns Boards off', (dir) => {
    const s = boardsStatus(env({ OBSIDIAN_BOARDS_DIR: dir }));
    expect(s.enabled).toBe(false);
    expect(s.state).toBe('error');
    expect(() => listBoards(env({ OBSIDIAN_BOARDS_DIR: dir }))).toThrow(BoardError);
  });

  test('OBSIDIAN_EXCLUDE can switch a boards folder off', () => {
    expect(boardsStatus(env({ OBSIDIAN_BOARDS_DIR: 'Private', OBSIDIAN_EXCLUDE: 'Private' })).enabled).toBe(false);
  });

  test('a symbolic-link boards folder is refused', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-outside-'));
    fs.symlinkSync(outside, path.join(vault, 'boards'));
    expect(boardsStatus(env()).enabled).toBe(false);
    expect(() => createBoard('Plan', env())).toThrow(BoardError);
    expect(fs.readdirSync(outside)).toEqual([]);
    fs.rmSync(outside, { recursive: true, force: true });
  });

  test.each([['../x'], ['a/b'], ['.env'], ['.hidden'], ['id_rsa'], ['_board-rules'], [''], ['x%2e%2e']])('board name %s is refused', (name) => {
    expect(() => boardFilename(name)).toThrow(BoardError);
  });

  test('a plain name becomes <name>.excalidraw.md', () => {
    expect(boardFilename('Obsidian beginners guide')).toEqual({ name: 'Obsidian beginners guide', filename: 'Obsidian beginners guide.excalidraw.md' });
    expect(boardFilename('Plan.excalidraw.md').filename).toBe('Plan.excalidraw.md');
  });
});

describe('boards: create, save, conflicts, rename, delete', () => {
  test('create writes an Obsidian-readable file under boards/ and lists it', () => {
    const made = createBoard('Video plan', env());
    expect(made.path).toBe('boards/Video plan.excalidraw.md');
    const text = fs.readFileSync(path.join(vault, made.path), 'utf8');
    expect(text).toContain('excalidraw-plugin: parsed');
    expect(listBoards(env()).map((b) => b.name)).toEqual(['Video plan']);
    expect(() => createBoard('Video plan', env())).toThrow(/already exists/);
  });

  test('the rules note and other markdown are not listed as boards', () => {
    createBoard('A', env());
    fs.writeFileSync(path.join(vault, 'boards', '_board-rules.md'), '# rules');
    fs.writeFileSync(path.join(vault, 'boards', 'README.md'), '# readme');
    expect(listBoards(env()).map((b) => b.name)).toEqual(['A']);
  });

  test('save needs the hash it loaded; a file changed on disk is a conflict, force overwrites', () => {
    const made = createBoard('Plan', env());
    const saved = saveBoard('Plan', { scene: scene(['one']), baseHash: made.hash }, env());
    expect(readBoard('Plan', env()).scene.elements.map((e) => e.text)).toEqual(['one']);

    const file = path.join(vault, saved.path);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('one ^el0', 'edited in Obsidian ^el0'));
    let err: unknown;
    try {
      saveBoard('Plan', { scene: scene(['two']), baseHash: saved.hash }, env());
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(BoardError);
    expect((err as BoardError).status).toBe(409);
    expect(fs.readFileSync(file, 'utf8')).toContain('edited in Obsidian');

    saveBoard('Plan', { scene: scene(['two']), baseHash: saved.hash, force: true }, env());
    expect(readBoard('Plan', env()).scene.elements.map((e) => e.text)).toEqual(['two']);
  });

  test('saving a board deleted on disk is a conflict', () => {
    const made = createBoard('Gone', env());
    fs.unlinkSync(path.join(vault, made.path));
    expect(() => saveBoard('Gone', { scene: scene(['x']), baseHash: made.hash }, env())).toThrow(/deleted or renamed/);
  });

  test('images go to boards/assets and come back as data URLs', () => {
    const made = createBoard('Shots', env());
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const id = 'a'.repeat(40);
    const withImage: BoardScene = {
      ...emptyScene(),
      elements: [{ id: 'img1', type: 'image', x: 0, y: 0, width: 10, height: 10, fileId: id }],
      files: { [id]: { id, mimeType: 'image/png', dataURL: 'data:image/png;base64,' + png.toString('base64') } },
    };
    saveBoard('Shots', { scene: withImage, baseHash: made.hash }, env());
    expect(fs.readFileSync(path.join(vault, 'boards', 'assets', id + '.png'))).toEqual(png);
    expect(fs.readFileSync(path.join(vault, made.path), 'utf8')).toContain(id + ': [[boards/assets/' + id + '.png]]');
    const back = readBoard('Shots', env());
    expect(back.scene.files[id]?.dataURL).toBe('data:image/png;base64,' + png.toString('base64'));
  });

  test('rename never replaces another board; delete removes the file', () => {
    createBoard('One', env());
    createBoard('Two', env());
    expect(() => renameBoard('One', 'Two', env())).toThrow(/already exists/);
    renameBoard('One', 'Three', env());
    expect(listBoards(env()).map((b) => b.name).sort()).toEqual(['Three', 'Two']);
    expect(() => renameBoard('Two', '../escape', env())).toThrow(BoardError);
    deleteBoard('Two', env());
    expect(listBoards(env()).map((b) => b.name)).toEqual(['Three']);
    expect(() => deleteBoard('Two', env())).toThrow(/not found/);
  });
});

describe('boards: rules note', () => {
  test('built-in rules until _board-rules.md is in the boards folder', () => {
    expect(readBoardRules(env())).toEqual({ source: 'default', text: DEFAULT_BOARD_RULES });
    fs.mkdirSync(path.join(vault, 'boards'));
    fs.writeFileSync(path.join(vault, 'boards', '_board-rules.md'), '# My rules\n- Blue headings');
    expect(readBoardRules(env())).toMatchObject({ source: 'vault', path: 'boards/_board-rules.md', text: '# My rules\n- Blue headings' });
  });

  test('the shipped template matches the built-in default', () => {
    const template = fs.readFileSync(path.join(process.cwd(), 'docs', 'board-rules.template.md'), 'utf8');
    expect(template).toBe(DEFAULT_BOARD_RULES);
  });
});
