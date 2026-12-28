# Projects

Live board. Absolute dates. `!` means waiting on the operator.

## In progress

| Project | State | Waiting on |
| --- | --- | --- |
| Roast Room | Draft PR, 2026-12-11. Native /roast-room page: 12 advisors, OpenAI council, sessions in the database. | ! Operator review of the draft pull request. Do not merge until that review. |
| GTM dashboards | Merged in #6, 2026-12-19. Buyer Signal, Viral Post Monitor, and ICP Gate read vault JSON under gtm-runs/. Live Treg spend stays paused. | Shipped. |
| Local Business dashboard | Merged in #7, 2026-12-19. /local-business reads gtm-runs/local-business/*.json or labelled GTA sample data. Live Treg spend stays paused. | Shipped. |
| CI and agent verification | Draft PR #9, 2026-12-28. Make GitHub Actions run on pushes to main and on every pull request; document verified lint, typecheck, test, and build commands. | ! Operator review of the draft pull request. Do not merge until that review. |

## Checklist

- [x] Roast Room page, OpenAI adapter, setup key, session store (2026-12-11)
- [ ] ! Review the Roast Room draft pull request
- [x] Buyer Signal, Viral Monitor, and ICP Gate pages with vault JSON reads (2026-12-19)
- [x] GTM dashboards merged in #6 (2026-12-19)
- [x] Local Business dashboard at /local-business with vault JSON and labelled sample data (2026-12-19)
- [x] Local Business dashboard merged in #7 (2026-12-19)
- [x] CI workflow triggers, lint script, and AGENTS.md verification commands (2026-12-28)
- [ ] ! Review the CI and agent verification draft pull request
