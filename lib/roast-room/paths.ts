import path from 'node:path';

/** Upstream brains, agents, and roster. Portraits live in public/roast-room. */
export const ROAST_DIR = path.join(process.cwd(), 'lib', 'roast-room');
export const BRAINS_DIR = path.join(ROAST_DIR, 'brains');
export const AGENTS_DIR = path.join(ROAST_DIR, 'agents');
export const ROSTER_PATH = path.join(ROAST_DIR, 'roster.json');
