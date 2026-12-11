/**
 * Past councils and the two model ids. Rows live in the FounderOS database.
 * A fresh install has neither table filled: nothing is seeded.
 */
import type Database from 'better-sqlite3';
import { OPENAI_CHAIR_MODEL, OPENAI_SEAT_MODEL, isModelId } from '@/lib/roast-room/models';
import type { CouncilSession, RoastMode } from '@/lib/roast-room/council';

export const ROAST_DDL = `
CREATE TABLE IF NOT EXISTS roast_sessions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL,
  prompt TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS roast_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seat_model TEXT NOT NULL,
  chair_model TEXT NOT NULL
);
`;

export type RoastSettings = { seatModel: string; chairModel: string };

export type SessionSummary = {
  id: string;
  title: string;
  status: CouncilSession['status'];
  mode: RoastMode;
  prompt: string;
  createdAt: string;
  updatedAt: string;
};

type SessionRow = {
  id: string;
  created_at: string;
  updated_at: string;
  status: string;
  title: string;
  mode: string;
  prompt: string;
  payload: string;
};

function asMode(value: string): RoastMode {
  return value === 'quick' ? 'quick' : 'full';
}

function asStatus(value: string): CouncilSession['status'] {
  if (value === 'done' || value === 'error' || value === 'running') return value;
  return 'error';
}

export function roastRepo(db: InstanceType<typeof Database>) {
  db.exec(ROAST_DDL);

  return {
    settings(): RoastSettings {
      const row = db.prepare('SELECT seat_model, chair_model FROM roast_settings WHERE id = 1').get() as
        | { seat_model: string; chair_model: string }
        | undefined;
      return {
        seatModel: row && isModelId(row.seat_model) ? row.seat_model : OPENAI_SEAT_MODEL,
        chairModel: row && isModelId(row.chair_model) ? row.chair_model : OPENAI_CHAIR_MODEL,
      };
    },
    saveSettings(next: RoastSettings): RoastSettings {
      if (!isModelId(next.seatModel) || !isModelId(next.chairModel)) throw new Error('A model id must be letters, numbers, and . _ : -');
      db.prepare(
        `INSERT INTO roast_settings (id, seat_model, chair_model) VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET seat_model = excluded.seat_model, chair_model = excluded.chair_model`,
      ).run(next.seatModel, next.chairModel);
      return this.settings();
    },
    save(session: CouncilSession): void {
      db.prepare(
        `INSERT INTO roast_sessions (id, created_at, updated_at, status, title, mode, prompt, payload)
         VALUES (@id, @created_at, @updated_at, @status, @title, @mode, @prompt, @payload)
         ON CONFLICT(id) DO UPDATE SET
           updated_at = excluded.updated_at, status = excluded.status, title = excluded.title, payload = excluded.payload`,
      ).run({
        id: session.id,
        created_at: session.createdAt,
        updated_at: session.updatedAt,
        status: session.status,
        title: session.title,
        mode: session.mode,
        prompt: session.prompt,
        payload: JSON.stringify({
          phase: session.phase,
          error: session.error,
          state: session.state,
          events: session.events,
          verdictMd: session.verdictMd,
          usage: session.usage,
        }),
      });
    },
    list(): SessionSummary[] {
      const rows = db.prepare('SELECT id, created_at, updated_at, status, title, mode, prompt FROM roast_sessions ORDER BY created_at DESC').all() as Omit<SessionRow, 'payload'>[];
      return rows.map((r) => ({
        id: r.id,
        title: r.title || r.prompt.slice(0, 80),
        status: asStatus(r.status),
        mode: asMode(r.mode),
        prompt: r.prompt,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    },
    get(id: string): CouncilSession | null {
      const row = db.prepare('SELECT * FROM roast_sessions WHERE id = ?').get(id) as SessionRow | undefined;
      if (!row) return null;
      let payload: Partial<CouncilSession> = {};
      try {
        payload = JSON.parse(row.payload) as Partial<CouncilSession>;
      } catch {
        payload = {};
      }
      return {
        id: row.id,
        prompt: row.prompt,
        mode: asMode(row.mode),
        status: asStatus(row.status),
        title: row.title,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        phase: typeof payload.phase === 'string' ? payload.phase : '',
        error: typeof payload.error === 'string' ? payload.error : null,
        state: payload.state ?? { prompt: row.prompt, mode: asMode(row.mode), pick: false, board: [], seats: [], cards: { 1: {}, 2: {}, 3: {} }, scores: {}, rounds: [] },
        events: Array.isArray(payload.events) ? payload.events : [],
        verdictMd: typeof payload.verdictMd === 'string' ? payload.verdictMd : '',
        usage: payload.usage ?? { calls: 0, input: 0, output: 0 },
      };
    },
  };
}
