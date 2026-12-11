import { getDb } from '@/lib/data';
import { DISCLAIMER, type CouncilSession } from '@/lib/roast-room/council';
import { estimateCalls, type CallEstimate } from '@/lib/roast-room/estimate';
import { MISSING_KEY_MESSAGE, openAIKey } from '@/lib/roast-room/key';
import { OPENAI_CHAIR_MODEL, OPENAI_PRICE_NOTE, OPENAI_SEAT_MODEL } from '@/lib/roast-room/models';
import { readSession } from '@/lib/roast-room/runner';
import { allSeats, defaultBoard, type Seat } from '@/lib/roast-room/seats';
import type { SessionSummary } from '@/lib/roast-room/store';

export type RoastPageData = {
  configured: boolean;
  message: string | null;
  seats: Seat[];
  defaultBoard: string[];
  estimate: { full: CallEstimate; quick: CallEstimate };
  settings: { seatModel: string; chairModel: string; seatDefault: string; chairDefault: string; priceNote: string };
  sessions: SessionSummary[];
  session: CouncilSession | null;
  disclaimer: string;
};

export function loadRoastPage(sessionId: string | null): RoastPageData {
  const db = getDb();
  const settings = db.roast.settings();
  const configured = Boolean(openAIKey());
  return {
    configured,
    message: configured ? null : MISSING_KEY_MESSAGE,
    seats: allSeats().map(({ key, name, short, initials, slug, pillar, question, dimension }) => ({
      key, name, short, initials, slug, pillar, question, dimension,
    })),
    defaultBoard: defaultBoard(),
    estimate: { full: estimateCalls('full'), quick: estimateCalls('quick') },
    settings: {
      seatModel: settings.seatModel,
      chairModel: settings.chairModel,
      seatDefault: OPENAI_SEAT_MODEL,
      chairDefault: OPENAI_CHAIR_MODEL,
      priceNote: OPENAI_PRICE_NOTE,
    },
    sessions: db.roast.list(),
    session: sessionId ? readSession(sessionId) : null,
    disclaimer: DISCLAIMER,
  };
}
