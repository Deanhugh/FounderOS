# FounderOS (on GladOS): agent rules

Full project notes live in **CLAUDE.md** (same directory) — read it first.
This file exists so non-Claude agents (Codex, etc.) get the same house rules.

## Non-negotiables
- **Never commit or copy secrets.** Credentials live in `.env.local`
  (gitignored); `lib/creds.ts` resolves them.
- **Never push to a remote without the operator's explicit yes.** Commit
  locally, small checkpoints, often.
- **Honest or absent.** Nothing in the UI may claim a state the system is not
  actually in.
- **Tests before claims.** `npm test` and `npm run typecheck` must pass.

## Verification

Use **Node.js 22** (CI pins `node-version: 22`; `.node-version` is `22`).
Node 18 breaks a regex this app uses. Node 24 has no prebuilt `better-sqlite3`
and has crashed `npm test` (`Assertion failed: (env) != nullptr`).

No API keys or `.env.local` are required for these commands. Tests set their
own hermetic env in `vitest.config.ts`. `npm run build` needs a writable local
disk for `.next/`.

```bash
node -v          # expect v22.x
npm ci           # lockfile install; needs a C/C++ toolchain only if better-sqlite3 has no prebuild
npm run lint     # next lint over app/, components/, lib/, founderos/
npm run typecheck
npm test
NEXT_TELEMETRY_DISABLED=1 npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same lint, typecheck,
test, and build steps on every pull request and on pushes to `main`.
