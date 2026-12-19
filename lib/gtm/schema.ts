/**
 * Zod schemas for vault GTM run files under gtm-runs/{kind}/*.json.
 * Writers (Samantha, Marcia, Alton) should match these shapes; extra keys
 * are stripped. Invalid files are skipped, never thrown to the page.
 */
import { z } from 'zod';

export const GTM_KINDS = ['buyer-signal', 'viral-monitor', 'icp-gate', 'local-business'] as const;
export type GtmKind = (typeof GTM_KINDS)[number];

export const SAMPLE_BANNER = 'Sample Data — Live Treg Spend Paused';

const Usd = z.number().finite().nonnegative();
const Prob = z.number().finite().min(0).max(1);
const Fit = z.number().finite().min(0).max(3);

export const PipelineStepSchema = z.object({
  id: z.string().min(1).max(80),
  provider: z.enum(['treg', 'jev']),
  label: z.string().min(1).max(120),
  detail: z.string().max(240).default(''),
  usd: Usd,
  calls: z.number().int().nonnegative().optional(),
});
export type PipelineStep = z.infer<typeof PipelineStepSchema>;

export const BuyerPostSchema = z.object({
  id: z.string().min(1).max(80),
  author: z.string().min(1).max(120),
  headline: z.string().max(240).default(''),
  excerpt: z.string().max(2000).default(''),
  postedAgo: z.string().max(40).default(''),
  onTopic: Prob,
  reactions: z.number().int().nonnegative().default(0),
  comments: z.number().int().nonnegative().default(0),
  reposts: z.number().int().nonnegative().default(0),
});
export type BuyerPost = z.infer<typeof BuyerPostSchema>;

export const BuyerPersonSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  headline: z.string().max(240).default(''),
  role: z.string().min(1).max(40),
  tier: z.enum(['decision_maker', 'user', 'not_lead']),
  fit: Fit,
  signal: z.enum(['commented', 'reacted']),
  email: z.string().max(160).nullable().default(null),
  country: z.enum(['Canada', 'US']),
  company: z.string().max(120).optional(),
  compliance: z.object({
    caslCheck: z.boolean().default(false),
    usNoContact: z.boolean().default(false),
    dncChecked: z.boolean().default(false),
  }),
  probabilities: z.object({
    decisionMaker: Prob,
    user: Prob,
    notLead: Prob,
  }),
  signals: z.array(z.string().max(160)).max(20).default([]),
});
export type BuyerPerson = z.infer<typeof BuyerPersonSchema>;

export const BuyerSignalRunSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(1).max(80),
  kind: z.literal('buyer-signal'),
  label: z.string().min(1).max(160),
  ranAt: z.string().min(1).max(40),
  query: z.string().max(160).default(''),
  spend: z.object({ jevUsd: Usd, tregUsd: Usd }),
  summary: z.object({
    postsAnalyzed: z.number().int().nonnegative(),
    peopleRanked: z.number().int().nonnegative(),
    decisionMakers: z.number().int().nonnegative(),
    users: z.number().int().nonnegative(),
    notLeads: z.number().int().nonnegative(),
  }),
  pipeline: z.array(PipelineStepSchema).max(20).default([]),
  posts: z.array(BuyerPostSchema).max(200).default([]),
  people: z.array(BuyerPersonSchema).max(2000).default([]),
});
export type BuyerSignalRun = z.infer<typeof BuyerSignalRunSchema>;

export const ViralPostSchema = z.object({
  id: z.string().min(1).max(80),
  author: z.string().min(1).max(120),
  handle: z.string().min(1).max(80),
  followers: z.number().int().nonnegative().default(0),
  verified: z.boolean().default(false),
  text: z.string().max(2000).default(''),
  url: z.string().max(300).optional(),
  category: z.enum(['organic', 'paid', 'irrelevant']),
  organic: Prob,
  paidReach: Prob,
  authenticity: z.number().finite().min(0).max(5),
  engagement: z.object({
    likes: z.number().int().nonnegative().default(0),
    replies: z.number().int().nonnegative().default(0),
    reposts: z.number().int().nonnegative().default(0),
    bookmarks: z.number().int().nonnegative().default(0),
    quotes: z.number().int().nonnegative().default(0),
    views: z.number().int().nonnegative().optional(),
  }),
  ratios: z.object({
    likes: Prob,
    replies: Prob,
    reposts: Prob,
    bookmarks: Prob,
    quotes: Prob,
  }),
});
export type ViralPost = z.infer<typeof ViralPostSchema>;

export const ViralMonitorRunSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(1).max(80),
  kind: z.literal('viral-monitor'),
  label: z.string().min(1).max(160),
  ranAt: z.string().min(1).max(40),
  spend: z.object({ jevUsd: Usd, tregUsd: Usd }),
  summary: z.object({
    postsAnalyzed: z.number().int().nonnegative(),
    organic: z.number().int().nonnegative(),
    paid: z.number().int().nonnegative(),
    irrelevant: z.number().int().nonnegative(),
  }),
  pipeline: z.array(PipelineStepSchema).max(20).default([]),
  searchPhrases: z
    .array(
      z.object({
        phrase: z.string().min(1).max(80),
        hits: z.number().int().nonnegative(),
        inTop: z.number().int().nonnegative(),
      }),
    )
    .max(40)
    .default([]),
  posts: z.array(ViralPostSchema).max(400).default([]),
});
export type ViralMonitorRun = z.infer<typeof ViralMonitorRunSchema>;

export const IcpCompanySchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  domain: z.string().min(1).max(160),
  source: z.enum(['Google Maps', 'B2B List', 'LinkedIn']),
  vertical: z.string().min(1).max(80),
  country: z.enum(['Canada', 'US']),
  tags: z.array(z.string().max(40)).max(12).default([]),
  icpScore: Prob,
  staff: z.number().int().nonnegative().optional(),
  compliance: z.object({
    usNoContact: z.boolean().default(false),
    caslReview: z.boolean().default(false),
    dncChecked: z.boolean().default(false),
  }),
});
export type IcpCompany = z.infer<typeof IcpCompanySchema>;

export const IcpGateRunSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(1).max(80),
  kind: z.literal('icp-gate'),
  label: z.string().min(1).max(160),
  ranAt: z.string().min(1).max(40),
  spend: z.object({ jevUsd: Usd }),
  enrichmentUsdPerCompany: Usd,
  defaultThreshold: Prob.default(0.7),
  companies: z.array(IcpCompanySchema).max(5000).default([]),
});
export type IcpGateRun = z.infer<typeof IcpGateRunSchema>;

const Rating = z.number().finite().min(0).max(5);
const Count = z.number().int().nonnegative();

export const LocalSocialSchema = z.object({
  handle: z.string().min(1).max(80),
  followers: Count.optional(),
  likes: Count.optional(),
  subscribers: Count.optional(),
});
export type LocalSocial = z.infer<typeof LocalSocialSchema>;

export const LocalContactLineSchema = z.object({
  field: z.string().min(1).max(40),
  source: z.string().min(1).max(40),
  value: z.string().max(240).nullable(),
  extra: z.string().max(80).optional(),
});
export type LocalContactLine = z.infer<typeof LocalContactLineSchema>;

export const LocalCompetitorSchema = z.object({
  name: z.string().min(1).max(160),
  rating: Rating,
  reviewCount: Count,
  distanceKm: z.number().finite().nonnegative(),
  rank: Count.nullable().default(null),
  liveAds: Count.default(0),
});
export type LocalCompetitor = z.infer<typeof LocalCompetitorSchema>;

export const LocalReviewTopicSchema = z.object({
  label: z.string().min(1).max(80),
  count: Count,
  sentiment: z.enum(['positive', 'negative']),
});
export type LocalReviewTopic = z.infer<typeof LocalReviewTopicSchema>;

export const LocalInsightSchema = z.object({
  text: z.string().min(1).max(240),
  badges: z.array(z.object({ label: z.string().min(1).max(40), tone: z.enum(['ok', 'warn', 'muted', 'accent']) })).max(6).default([]),
});
export type LocalInsight = z.infer<typeof LocalInsightSchema>;

export const LocalBusinessSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  category: z.string().min(1).max(80),
  neighborhood: z.string().min(1).max(80),
  address: z.string().min(1).max(200),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  rating: Rating,
  reviewCount: Count,
  phone: z.string().max(40).nullable().default(null),
  email: z.string().max(160).nullable().default(null),
  emailSource: z.string().max(40).nullable().default(null),
  website: z.string().max(200).nullable().default(null),
  hours: z.string().max(80).nullable().default(null),
  openStatus: z.enum(['open', 'closed', 'unknown']).default('unknown'),
  closed: z.boolean().default(false),
  instagram: LocalSocialSchema.nullable().default(null),
  facebook: LocalSocialSchema.nullable().default(null),
  youtube: LocalSocialSchema.nullable().default(null),
  liveAds: Count.default(0),
  replyRate: Prob.default(0),
  mapsRank: Count.nullable().default(null),
  lookups: Count.default(10),
  sources: Count.default(6),
  contact: z.array(LocalContactLineSchema).max(16).default([]),
  reviews: z.object({
    distribution: z.object({
      5: Count,
      4: Count,
      3: Count,
      2: Count,
      1: Count,
    }),
    answered: Count.default(0),
    avgReplyDays: z.number().finite().nonnegative().default(0),
    localAvgReplyRate: Prob.default(0),
    topics: z.array(LocalReviewTopicSchema).max(12).default([]),
    insights: z.array(LocalInsightSchema).max(8).default([]),
  }),
  competition: z.object({
    within3km: Count.default(0),
    rankTiers: z.object({
      within1km: z.string().max(80).default(''),
      from1to24: z.string().max(80).default(''),
      beyond24: z.string().max(80).default(''),
    }),
    competitors: z.array(LocalCompetitorSchema).max(20).default([]),
  }),
  ads: z.object({
    headline: z.string().max(160).nullable().default(null),
    platform: z.string().max(40).nullable().default(null),
    destinationUrl: z.string().max(200).nullable().default(null),
    monthsNonStop: Count.default(0),
    monthly: z.array(z.object({ month: z.string().min(1).max(12), active: z.boolean() })).max(12).default([]),
    competitorAdCounts: z.array(z.object({ name: z.string().min(1).max(160), count: Count, self: z.boolean().default(false) })).max(12).default([]),
  }),
});
export type LocalBusiness = z.infer<typeof LocalBusinessSchema>;

export const LocalBusinessRunSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(1).max(80),
  kind: z.literal('local-business'),
  label: z.string().min(1).max(160),
  ranAt: z.string().min(1).max(40),
  query: z.object({
    category: z.string().min(1).max(80),
    location: z.string().min(1).max(80),
  }),
  spend: z.object({ jevUsd: Usd, tregUsd: Usd }),
  summary: z.object({
    found: Count,
    withPhone: Count,
    withWebsite: Count,
    withEmail: Count,
    withAds: Count,
  }),
  pipeline: z.array(PipelineStepSchema).max(20).default([]),
  businesses: z.array(LocalBusinessSchema).max(2000).default([]),
});
export type LocalBusinessRun = z.infer<typeof LocalBusinessRunSchema>;

export type GtmRun = BuyerSignalRun | ViralMonitorRun | IcpGateRun | LocalBusinessRun;

export const RUN_SCHEMAS = {
  'buyer-signal': BuyerSignalRunSchema,
  'viral-monitor': ViralMonitorRunSchema,
  'icp-gate': IcpGateRunSchema,
  'local-business': LocalBusinessRunSchema,
} as const;

export type RunListItem = { id: string; label: string; ranAt: string; path: string };

export type GtmBoardPayload<T extends GtmRun> = {
  ok: true;
  kind: T['kind'];
  source: 'vault' | 'sample';
  banner: string | null;
  spendHold: true;
  vault: { configured: boolean; detail: string };
  runs: RunListItem[];
  run: T;
};
