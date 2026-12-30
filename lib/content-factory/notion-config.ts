import { runtimeEnv } from '@/lib/creds';

/** Howard-approved Content Database. Override with CONTENT_FACTORY_DATABASE_ID. */
export const DEFAULT_CONTENT_DATABASE_ID = '2e8c46a6-fe57-831e-918b-015078e765e1';

/**
 * Notion content-calendar wiring. Database ID and property names stay
 * configurable through env / .env.local. Defaults match the live Content
 * Database Howard confirmed.
 */
export type ContentFactoryNotionConfig = {
  apiKey: string | null;
  databaseId: string | null;
  dataSourceId: string | null;
  props: {
    title: string;
    stage: string;
    status: string;
    project: string;
    assignee: string;
    writer: string;
    design: string;
    platform: string;
    channel: string;
    publishDate: string;
    dueDate: string;
    assetLink: string;
    postLink: string;
    howardApproved: string;
    notes: string;
  };
};

function trimOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function prop(env: Record<string, string | undefined>, key: string, fallback: string): string {
  return trimOrNull(env[key]) ?? fallback;
}

export function contentFactoryNotionConfig(
  env: Record<string, string | undefined> = runtimeEnv(),
): ContentFactoryNotionConfig {
  const databaseOverride = env.CONTENT_FACTORY_DATABASE_ID;
  return {
    apiKey: trimOrNull(env.NOTION_API_KEY),
    databaseId:
      databaseOverride !== undefined
        ? trimOrNull(databaseOverride)
        : DEFAULT_CONTENT_DATABASE_ID,
    dataSourceId: trimOrNull(env.CONTENT_FACTORY_DATA_SOURCE_ID),
    props: {
      title: prop(env, 'CONTENT_FACTORY_PROP_TITLE', 'Name'),
      stage: prop(env, 'CONTENT_FACTORY_PROP_STAGE', 'Stage'),
      status: prop(env, 'CONTENT_FACTORY_PROP_STATUS', 'Status'),
      project: prop(env, 'CONTENT_FACTORY_PROP_PROJECT', 'Brand'),
      assignee: prop(env, 'CONTENT_FACTORY_PROP_ASSIGNEE', 'Assignee'),
      writer: prop(env, 'CONTENT_FACTORY_PROP_WRITER', 'Writer'),
      design: prop(env, 'CONTENT_FACTORY_PROP_DESIGN', 'Design'),
      platform: prop(env, 'CONTENT_FACTORY_PROP_PLATFORM', 'Platform'),
      channel: prop(env, 'CONTENT_FACTORY_PROP_CHANNEL', 'Channel'),
      publishDate: prop(env, 'CONTENT_FACTORY_PROP_PUBLISH_DATE', 'Post Date'),
      dueDate: prop(env, 'CONTENT_FACTORY_PROP_DUE_DATE', 'Due Date'),
      assetLink: prop(env, 'CONTENT_FACTORY_PROP_ASSET_LINK', 'Asset Link'),
      postLink: prop(env, 'CONTENT_FACTORY_PROP_POST_LINK', 'Post Link'),
      howardApproved: prop(env, 'CONTENT_FACTORY_PROP_HOWARD_APPROVED', 'Howard Approved'),
      notes: prop(env, 'CONTENT_FACTORY_PROP_NOTES', 'Notes'),
    },
  };
}

export function notionReady(config: ContentFactoryNotionConfig = contentFactoryNotionConfig()): boolean {
  return Boolean(config.apiKey && (config.databaseId || config.dataSourceId));
}
