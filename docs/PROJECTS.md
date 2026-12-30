# Projects

Live board. Absolute dates. `!` means waiting on the operator.

## In progress

| Project | State | Waiting on |
| --- | --- | --- |
| Roast Room | Draft PR, 2026-12-11. Native /roast-room page: 12 advisors, OpenAI council, sessions in the database. | ! Operator review of the draft pull request. Do not merge until that review. |
| GTM dashboards | Merged in #6, 2026-12-19. Buyer Signal, Viral Post Monitor, and ICP Gate read vault JSON under gtm-runs/. Live Treg spend stays paused. | Shipped. |
| Local Business dashboard | Merged in #7, 2026-12-19. /local-business reads gtm-runs/local-business/*.json or labelled GTA sample data. Live Treg spend stays paused. | Shipped. |
| Content Factory | Merged in #10, 2026-12-30. /content-factory board, review desk, and process map. Reads the Notion Content Database when a key is set; otherwise labelled example data. | Shipped. Share the Content Database with the Notion integration. |
| Software Factory | PR #11, 2026-12-30. /software-factory lane board and /software-factory/map. Linear and GitHub reads, labelled sample data when keys are missing. Read-only. | ! Operator review of the pull request. Do not merge until that review. |

## Checklist

- [x] Roast Room page, OpenAI adapter, setup key, session store (2026-12-11)
- [ ] ! Review the Roast Room draft pull request
- [x] Buyer Signal, Viral Monitor, and ICP Gate pages with vault JSON reads (2026-12-19)
- [x] GTM dashboards merged in #6 (2026-12-19)
- [x] Local Business dashboard at /local-business with vault JSON and labelled sample data (2026-12-19)
- [x] Local Business dashboard merged in #7 (2026-12-19)
- [x] Content Factory Release 1: board, review desk, process map, Notion mapping (2026-12-29)
- [x] Content Factory merged in #10 (2026-12-30)
- [ ] ! Share the Notion Content Database with the integration and confirm NOTION_API_KEY
- [x] Software Factory board, process map, Linear/GitHub reads, sample mode (2026-12-29)
- [ ] ! Review the Software Factory pull request
