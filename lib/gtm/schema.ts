/**
 * Zod schemas for vault GTM run files under gtm-runs/{kind}/*.json.
 * Writers (Samantha, Marcia, Alton) should match these shapes; extra keys
 * are stripped. Invalid files are skipped, never thrown to the page.
 */
import { z } from 'zod';

export const GTM_KINDS = ['buyer-signal', 'viral-monitor', 'icp-gate'] as const;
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

export type GtmRun = BuyerSignalRun | ViralMonitorRun | IcpGateRun;

export const RUN_SCHEMAS = {
  'buyer-signal': BuyerSignalRunSchema,
  'viral-monitor': ViralMonitorRunSchema,
  'icp-gate': IcpGateRunSchema,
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
