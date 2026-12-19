---
summary: JSON format for vault GTM run files that feed Buyer Signal, Viral Post Monitor, ICP Gate, and Local Business.
updated: 2026-12-19
---

# GTM dashboard run files

FounderOS reads these files from the connected Obsidian vault (`OBSIDIAN_VAULT`). It never writes them, never calls Treg or Jev, and never opens deny-listed folders such as `keys/`.

Drop one JSON file per run:

- `gtm-runs/buyer-signal/*.json`
- `gtm-runs/viral-monitor/*.json`
- `gtm-runs/icp-gate/*.json`
- `gtm-runs/local-business/*.json`

File names must be a single stem plus `.json` (`A–Z`, `a–z`, `0–9`, `.`, `_`, `-`). Symbolic links, files over 1 MiB, and invalid JSON are skipped. When a folder has no valid run, the matching page shows labelled sample data and the banner **Sample Data — Live Treg Spend Paused**.

`schemaVersion` is `1`. Extra keys are ignored. Probabilities are `0`–`1`. Money is USD.

## Shared fields

Every run needs:

| Field | Type | Notes |
| --- | --- | --- |
| `schemaVersion` | `1` | Optional; defaults to 1 |
| `id` | string | Stable id used by `?run=` |
| `kind` | string | Must match the folder |
| `label` | string | Shown in the run selector |
| `ranAt` | ISO-8601 string | Newest run is the default |

Pipeline steps, when present:

```json
{ "id": "search", "provider": "treg", "label": "LinkedIn post search", "detail": "20 posts, past week", "usd": 0.004, "calls": 4 }
```

`provider` is `treg` or `jev`.

## Buyer Signal (`kind`: `buyer-signal`)

```json
{
  "schemaVersion": 1,
  "id": "2026-12-18-enrichment",
  "kind": "buyer-signal",
  "label": "Enrichment commenters",
  "ranAt": "2026-12-18T16:04:00.000Z",
  "query": "Enrichment",
  "spend": { "jevUsd": 0.013, "tregUsd": 0.87 },
  "summary": {
    "postsAnalyzed": 20,
    "peopleRanked": 368,
    "decisionMakers": 56,
    "users": 24,
    "notLeads": 0
  },
  "pipeline": [],
  "posts": [
    {
      "id": "p1",
      "author": "Mara Ellison",
      "headline": "Owner, field-service ops",
      "excerpt": "Score the company first.",
      "postedAgo": "5 days ago",
      "onTopic": 0.91,
      "reactions": 128,
      "comments": 33,
      "reposts": 6
    }
  ],
  "people": [
    {
      "id": "c1",
      "name": "Elena Voss",
      "headline": "Director of Operations",
      "role": "operations",
      "tier": "decision_maker",
      "fit": 1.99,
      "signal": "reacted",
      "email": "elena.voss@northline-field.example",
      "country": "Canada",
      "company": "Northline Field Co",
      "compliance": { "caslCheck": true, "usNoContact": false, "dncChecked": true },
      "probabilities": { "decisionMaker": 0.92, "user": 0.07, "notLead": 0.01 },
      "signals": ["Reacted on an on-topic post"]
    }
  ]
}
```

- Posts with `onTopic` ≥ `0.70` render as kept.
- `tier` is `decision_maker` (fit ≥ 1.5), `user` (fit ≥ 0.8), or `not_lead`.
- `role` is a free label used as a filter pill (`founder / exec`, `operations`, `GTM ops`, `engineer`, `vendor`, …).
- `signal` is `commented` or `reacted`.
- `country` is `Canada` or `US`.
- `email` may be `null`.

## Viral Post Monitor (`kind`: `viral-monitor`)

```json
{
  "schemaVersion": 1,
  "id": "2026-12-18-launches",
  "kind": "viral-monitor",
  "label": "24h launch watch",
  "ranAt": "2026-12-18T06:01:31.000Z",
  "spend": { "jevUsd": 0.00557, "tregUsd": 0.043 },
  "summary": { "postsAnalyzed": 90, "organic": 6, "paid": 7, "irrelevant": 77 },
  "pipeline": [],
  "searchPhrases": [{ "phrase": "introducing", "hits": 3, "inTop": 60 }],
  "posts": [
    {
      "id": "o1",
      "author": "Northline Dispatch",
      "handle": "@northline.sample",
      "followers": 8200,
      "verified": false,
      "text": "Launching today: route confirmation.",
      "url": "https://x.com/northline/status/1",
      "category": "organic",
      "organic": 0.81,
      "paidReach": 0.06,
      "authenticity": 2.8,
      "engagement": { "likes": 412, "replies": 67, "reposts": 29, "bookmarks": 44, "quotes": 8, "views": 19400 },
      "ratios": { "likes": 0.021, "replies": 0.0035, "reposts": 0.0015, "bookmarks": 0.0023, "quotes": 0.0004 }
    }
  ]
}
```

`category` is `organic`, `paid`, or `irrelevant`. Only organic and paid posts render in the two centre/right columns. The paste-a-link control does not score a URL while live Treg spend is paused.

## ICP Gate (`kind`: `icp-gate`)

```json
{
  "schemaVersion": 1,
  "id": "2026-12-18-maps",
  "kind": "icp-gate",
  "label": "Maps + list gate",
  "ranAt": "2026-12-18T15:20:00.000Z",
  "spend": { "jevUsd": 0.042 },
  "enrichmentUsdPerCompany": 0.18,
  "defaultThreshold": 0.7,
  "companies": [
    {
      "id": "g1",
      "name": "Northline Field Co",
      "domain": "northline-field.example",
      "source": "Google Maps",
      "vertical": "trades / field services",
      "country": "Canada",
      "tags": ["Hiring admin", "100+ reviews", "Multiple locations"],
      "icpScore": 0.91,
      "staff": 18,
      "compliance": { "usNoContact": false, "caslReview": true, "dncChecked": true }
    }
  ]
}
```

- `source` is `Google Maps`, `B2B List`, or `LinkedIn`.
- The page slider (0.50–0.95) decides Pass vs Drop from `icpScore`. The JSON does not store the live slider value.
- Enrichment saved = dropped count × `enrichmentUsdPerCompany`.
- Copy Quote Summary copies the current queue. It does not start a paid Treg run.

## Read API

Localhost GET only:

- `/api/gtm/buyer-signal?run=<id>`
- `/api/gtm/viral-monitor?run=<id>`
- `/api/gtm/icp-gate?run=<id>`
- `/api/gtm/local-business?run=<id>`

Each answers 200 with `{ ok, source, banner, runs, run }`. `source` is `vault` or `sample`.

## Local Business (`kind`: `local-business`)

```json
{
  "schemaVersion": 1,
  "id": "2026-12-18-gta-plumbers",
  "kind": "local-business",
  "label": "GTA plumbers",
  "ranAt": "2026-12-18T14:10:00.000Z",
  "query": { "category": "Plumbers", "location": "Toronto, ON" },
  "spend": { "jevUsd": 0.012, "tregUsd": 0.84 },
  "summary": { "found": 14, "withPhone": 14, "withWebsite": 9, "withEmail": 10, "withAds": 8 },
  "pipeline": [],
  "businesses": [
    {
      "id": "lb1",
      "name": "Harbourline Plumbing",
      "category": "Plumber",
      "neighborhood": "Leslieville",
      "address": "812 Queen St E, Toronto, ON",
      "lat": 43.6629,
      "lng": -79.334,
      "rating": 4.9,
      "reviewCount": 86,
      "phone": "416-555-0142",
      "email": "hello@harbourline.example",
      "emailSource": "Facebook",
      "website": null,
      "hours": "Mon–Sat, 7 am – 6 pm",
      "openStatus": "open",
      "closed": false,
      "instagram": { "handle": "@harbourlineplumb", "followers": 1900 },
      "facebook": { "handle": "/harbourlineplumb", "likes": 640 },
      "youtube": { "handle": "@harbourlineplumb", "subscribers": 212 },
      "liveAds": 3,
      "replyRate": 0.38,
      "mapsRank": 1,
      "lookups": 10,
      "sources": 6,
      "contact": [
        { "field": "Phone", "source": "Google Maps", "value": "416-555-0142" }
      ],
      "reviews": {
        "distribution": { "5": 81, "4": 3, "3": 1, "2": 0, "1": 1 },
        "answered": 33,
        "avgReplyDays": 4,
        "localAvgReplyRate": 0.71,
        "topics": [{ "label": "Fast response", "count": 41, "sentiment": "positive" }],
        "insights": [{ "text": "Wins on speed.", "badges": [{ "label": "Fast response", "tone": "ok" }] }]
      },
      "competition": {
        "within3km": 14,
        "rankTiers": { "within1km": "#1 on Google Maps", "from1to24": "In the top 10", "beyond24": "Not shown" },
        "competitors": [{ "name": "Queen East Drain Co", "rating": 4.8, "reviewCount": 611, "distanceKm": 0.6, "rank": 2, "liveAds": 14 }]
      },
      "ads": {
        "headline": "Same-day blocked drain repair",
        "platform": "Meta",
        "destinationUrl": null,
        "monthsNonStop": 4,
        "monthly": [{ "month": "Aug", "active": true }],
        "competitorAdCounts": [{ "name": "Harbourline (this one)", "count": 3, "self": true }]
      }
    }
  ]
}
```

- `website`, `email`, `phone`, and social objects may be `null`.
- `closed` is `true` when the listing is shut. `openStatus` is `open`, `closed`, or `unknown`.
- `replyRate` and `localAvgReplyRate` are `0`–`1`.
- The page never calls Treg. Catalog rates on the Cost panel are display-only. A paid run happens only after a quoted workflow is approved.
- When `gtm-runs/local-business/` has no valid file, `/local-business` shows the labelled Greater Toronto Area sample.
