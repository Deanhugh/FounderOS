import { describe, expect, test } from 'vitest';
import { mapStatusToStage, resolveAssignee, resolveStage } from '@/lib/content-factory/lanes';
import { filterCardsByProject, parseProject, parseProjectFilter } from '@/lib/content-factory/projects';
import { cardFromNotionPage } from '@/lib/content-factory/parse';
import { contentFactoryNotionConfig } from '@/lib/content-factory/notion-config';
import { SAMPLE_CARDS } from '@/lib/content-factory/sample';
import { loadContentFactoryBoard } from '@/lib/content-factory/load';

describe('Status to Stage mapping', () => {
  test.each([
    ['Idea', 'Ideas'],
    ['New', 'Ideas'],
    ['Next', 'Strategy'],
    ['Working', 'Writing'],
    ['In progress', 'Writing'],
    ['Filming', 'Howard records'],
    ['Editing', 'Video edit'],
    ['Scheduled', 'Howard approval'],
    ['Published', 'Published'],
    ['Done', 'Published'],
  ] as const)('%s maps to %s', (status, stage) => {
    expect(mapStatusToStage(status)).toBe(stage);
    expect(resolveStage(null, status)).toBe(stage);
  });

  test("Won't do is hidden when Stage is empty", () => {
    expect(mapStatusToStage("Won't do")).toBeNull();
    expect(resolveStage(null, "Won't do")).toBeNull();
    expect(resolveStage('', "Won't do")).toBeNull();
  });

  test('Stage wins over Status when Stage is a known lane', () => {
    expect(resolveStage('Design', 'New')).toBe('Design');
    expect(resolveStage('Blocked', "Won't do")).toBe('Blocked');
  });

  test('unknown Status with empty Stage lands in Ideas', () => {
    expect(resolveStage(null, 'Mystery')).toBe('Ideas');
  });
});

describe('project filter and Brand labels', () => {
  test('Notion Brand Howard Vernon becomes Howard Vernon Personal Brand', () => {
    expect(parseProject('Howard Vernon')).toBe('Howard Vernon Personal Brand');
    expect(parseProject('Orbit Prism')).toBe('Orbit Prism');
    expect(parseProjectFilter('Howard Vernon')).toBe('Howard Vernon Personal Brand');
  });

  test('All keeps every card; a project tab keeps only that brand', () => {
    const all = filterCardsByProject(SAMPLE_CARDS, 'All');
    expect(all).toHaveLength(SAMPLE_CARDS.length);
    const orbit = filterCardsByProject(SAMPLE_CARDS, 'Orbit Prism');
    expect(orbit.length).toBeGreaterThan(0);
    expect(orbit.every((card) => card.project === 'Orbit Prism')).toBe(true);
    expect(orbit.some((card) => card.project === 'SportsMyndz')).toBe(false);
    const personal = filterCardsByProject(SAMPLE_CARDS, 'Howard Vernon Personal Brand');
    expect(personal.every((card) => card.project === 'Howard Vernon Personal Brand')).toBe(true);
  });

  test('each sample card belongs to exactly one project', () => {
    for (const card of SAMPLE_CARDS) {
      expect(card.project).toBeTruthy();
    }
  });
});

describe('Notion page parsing', () => {
  const config = contentFactoryNotionConfig({
    NOTION_API_KEY: 'secret',
    CONTENT_FACTORY_DATABASE_ID: 'db',
  });

  test('Brand, Stage, Assignee, and Post Date read from the confirmed property names', () => {
    const card = cardFromNotionPage(
      {
        id: 'page-1',
        url: 'https://notion.so/page-1',
        properties: {
          Name: { type: 'title', title: [{ plain_text: 'Launch note' }] },
          Brand: { type: 'select', select: { name: 'Howard Vernon' } },
          Stage: { type: 'select', select: { name: 'Writing' } },
          Status: { type: 'select', select: { name: 'Working' } },
          Assignee: { type: 'select', select: { name: 'Howard 2.0' } },
          Platform: { type: 'relation', relation: [{ id: 'plat-email' }] },
          'Post Date': { type: 'date', date: { start: '2027-01-05' } },
          Notes: { type: 'rich_text', rich_text: [{ plain_text: 'Keep it short.' }] },
        },
      },
      config,
      { 'plat-email': 'Email' },
    );
    expect(card?.project).toBe('Howard Vernon Personal Brand');
    expect(card?.stage).toBe('Writing');
    expect(card?.assignee).toBe('Howard 2.0');
    expect(card?.platform).toBe('Email');
    expect(card?.publishDate).toBe('2027-01-05');
  });

  test('empty Assignee falls back to Writer, then Design', () => {
    expect(resolveAssignee(null, 'Ann', 'Iris')).toBe('Ann');
    expect(resolveAssignee('', '', 'Iris')).toBe('Iris');
    const card = cardFromNotionPage(
      {
        id: 'page-2',
        properties: {
          Name: { type: 'title', title: [{ plain_text: 'Poster' }] },
          Brand: { type: 'select', select: { name: "Vernon's Basketball Academy" } },
          Status: { type: 'select', select: { name: 'Filming' } },
          Writer: { type: 'select', select: { name: 'Rick' } },
          Design: { type: 'select', select: { name: 'Iris' } },
        },
      },
      config,
    );
    expect(card?.assignee).toBe('Rick');
    expect(card?.stage).toBe('Howard records');
  });

  test("Won't do pages with no Stage are omitted", () => {
    const card = cardFromNotionPage(
      {
        id: 'page-3',
        properties: {
          Name: { type: 'title', title: [{ plain_text: 'Dropped' }] },
          Status: { type: 'select', select: { name: "Won't do" } },
        },
      },
      config,
    );
    expect(card).toBeNull();
  });
});

describe('sample board loader', () => {
  test('no Notion key returns labelled example data', async () => {
    const prev = process.env.NOTION_API_KEY;
    delete process.env.NOTION_API_KEY;
    try {
      const board = await loadContentFactoryBoard();
      expect(board.source).toBe('sample');
      expect(board.canWrite).toBe(false);
      expect(board.banner).toMatch(/Example data/);
      expect(board.cards.length).toBeGreaterThan(0);
    } finally {
      if (prev === undefined) delete process.env.NOTION_API_KEY;
      else process.env.NOTION_API_KEY = prev;
    }
  });

  test('project query filters the sample board', async () => {
    const prev = process.env.NOTION_API_KEY;
    delete process.env.NOTION_API_KEY;
    try {
      const board = await loadContentFactoryBoard('SportsMyndz');
      expect(board.cards.every((card) => card.project === 'SportsMyndz')).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.NOTION_API_KEY;
      else process.env.NOTION_API_KEY = prev;
    }
  });
});
