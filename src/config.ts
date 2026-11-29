import 'dotenv/config';

const env = (name: string, fallback?: string) => process.env[name]?.trim() || fallback;

export function required(name: string): string {
  const v = env(name);
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export const config = {
  dryRun: env('DRY_RUN') === 'true',
  mockLlm: env('MOCK_LLM') === 'true',

  // Text generation. Auto-picks Gemini when only GEMINI_API_KEY is set; override with LLM_PROVIDER.
  llmProvider: (env('LLM_PROVIDER') ?? (env('ANTHROPIC_API_KEY') ? 'anthropic' : env('GEMINI_API_KEY') ? 'gemini' : 'anthropic')) as 'anthropic' | 'gemini',
  anthropicModel: env('ANTHROPIC_MODEL', 'claude-sonnet-5-5')!,
  geminiTextModel: env('GEMINI_TEXT_MODEL', 'gemini-3.8-flash')!,

  // WordPress (REST API + Application Password)
  wpUrl: env('WP_URL', '')!.replace(/\/+$/, ''),     // e.g. https://word-timezone.com/blog  (the folder where WordPress is installed)
  wpUser: env('WP_USER', '')!,
  wpAppPassword: env('WP_APP_PASSWORD', '')!,
  postStatus: env('POST_STATUS', 'publish') as 'publish' | 'draft' | 'future',
  authorId: env('WP_AUTHOR_ID') ? Number(env('WP_AUTHOR_ID')) : undefined,
  faqSchema: env('FAQ_SCHEMA', 'true') === 'true',

  // Content
  siteUrl: env('SITE_URL', 'https://word-timezone.com')!.replace(/\/+$/, ''),
  brandName: env('BRAND_NAME', 'WordTimezone')!,
  language: env('POST_LANGUAGE', 'English')!,
  minWords: Number(env('MIN_WORDS', '1000')),
  contentTz: env('CONTENT_TZ', 'Asia/Karachi')!,

  historyFile: 'data/history.json',
  queueFile: 'data/topics.txt',
  linksFile: 'data/site-links.json',
  outDir: 'out',
};
