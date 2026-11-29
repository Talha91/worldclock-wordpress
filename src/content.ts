import { readFile } from 'node:fs/promises';
import { config } from './config.js';
import { complete } from './llm.js';
import type { Plan } from './topics.js';

export interface Article {
  title: string;
  slug: string;
  focusKeyword: string;
  metaDescription: string;
  excerpt: string;
  tags: string[];
  category: string;
  imageHeadline: string;
  imageSubline: string;
  imageAlt: string;
  html: string;          // final post body (sanitized, links checked, table + CTA inserted)
  faq: { q: string; a: string }[];
  words: number;
}

interface SiteLinks {
  tools: { path: string; label: string; use: string }[];
  patterns: { pattern: string; use: string }[];
  countries: string[];
  existingBlogPosts: string[];
}

let linksCache: SiteLinks | undefined;
export async function siteLinks(): Promise<SiteLinks> {
  return (linksCache ??= JSON.parse(await readFile(config.linksFile, 'utf8')));
}

const SYSTEM = `You are the senior SEO content writer for ${config.brandName} (${config.siteUrl}), a free world clock, time zone converter and meeting planner website.
You write long-form WordPress blog articles that genuinely help readers and rank on Google.

Quality rules (Google helpful-content / E-E-A-T):
- Answer the search intent in the first 2–3 sentences (a clear "quick answer"), then go deeper.
- Original, practical, specific. Real scenarios (freelancers, remote teams, students, families abroad, travellers). No filler, no generic "in today's fast-paced world" intros.
- Every offset, time difference, conversion and DST date MUST come from the VERIFIED TIME FACTS block. Never invent numbers, statistics, studies, quotes, laws or dates. If a fact is not provided, describe it generally without numbers.
- No medical, legal or financial claims. No promises of rankings or results.
- Write in ${config.language}, friendly and expert, short paragraphs (2–4 sentences), scannable with H2/H3 headings, lists and bold key phrases.
- Use the focus keyword naturally in the title, first paragraph, one H2 and the meta description. No keyword stuffing.
- Mention ${config.brandName} tools only where they truly help (2–4 internal links total), using ONLY the URLs given in INTERNAL LINKS.

HTML rules for "bodyHtml": use only <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <a href>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <blockquote>. No <h1>, no inline styles, no scripts, no images, no FAQ section (FAQs go in the "faq" field), no conclusion titled "Conclusion" (use a useful heading instead).

Output ONLY one JSON object, no markdown fences.`;

function linkList(l: SiteLinks): string {
  const base = config.siteUrl;
  return [
    ...l.tools.map(t => `- ${base}${t.path} — ${t.label} (${t.use})`),
    ...l.patterns.map(p => `- ${base}${p.pattern} — ${p.use}`),
    `  ({country} must be one of: ${l.countries.join(', ')})`,
  ].join('\n');
}

function userPrompt(plan: Plan, date: string, avoid: string[], links: SiteLinks, retryNote = ''): string {
  return `Today: ${date}.
CATEGORY: ${plan.pillar.category}
GOAL: ${plan.pillar.goal}
BRIEF: ${plan.brief}
${plan.focusHint ? `SUGGESTED FOCUS KEYWORD: "${plan.focusHint}" (you may refine it to the most natural search phrase).\n` : ''}${plan.tableHtml ? 'A conversion/comparison TABLE will be inserted by code. Put the exact marker [[TABLE]] on its own line where it fits best (usually after the quick answer or after the first H2 section). Do not write your own conversion table.\n' : ''}
${plan.facts}

INTERNAL LINKS (the only allowed links; use full URLs exactly as written):
${linkList(links)}

EXISTING POSTS — do not duplicate these topics or titles:
${avoid.slice(0, 80).map(t => `- ${t}`).join('\n') || '(none)'}
${retryNote}
Length: ${config.minWords}–${config.minWords + 700} words in bodyHtml (excluding the table).

Return JSON with exactly these keys:
{
  "title": "SEO title, 45–65 characters, includes the focus keyword, no clickbait, no year unless the facts are year-specific",
  "slug": "short-keyword-slug (3–7 words, lowercase, hyphens)",
  "focusKeyword": "main search phrase",
  "metaDescription": "140–158 characters, includes the focus keyword, describes the benefit",
  "excerpt": "1–2 sentence summary for the blog index (max 240 characters)",
  "tags": ["3–6 short relevant tags"],
  "imageHeadline": "max 42 characters for the featured image",
  "imageSubline": "max 70 characters for the featured image",
  "imageAlt": "descriptive alt text for the featured image, max 120 characters",
  "bodyHtml": "the article HTML (rules above)",
  "faq": [{"q": "real question people search", "a": "40–80 word answer, plain text"}]  // 4–6 items
}`;
}

function extractJson(text: string): any {
  const t = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const start = t.indexOf('{'), end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON object in model output');
  return JSON.parse(t.slice(start, end + 1));
}

const clamp = (s: unknown, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '').trimEnd() + '…';
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const wordCount = (html: string) => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

const ALLOWED = new Set(['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'br', 'figure']);

/** Allow-list sanitizer: drops scripts/styles/iframes, unknown tags and all attributes except a[href]. */
export function sanitize(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed|noscript|form)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?h1\b[^>]*>/gi, m => m.replace(/h1/i, 'h2'))
    .replace(/<(\/?)([a-z0-9]+)\b([^>]*)>/gi, (_m, close: string, tag: string, attrs: string) => {
      const t = tag.toLowerCase();
      if (!ALLOWED.has(t)) return '';
      if (close) return `</${t}>`;
      if (t === 'a') {
        const href = attrs.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
        return href ? `<a href="${esc(href)}">` : '<a>';
      }
      return `<${t}>`;
    });
}

/** Keeps only links to known site pages; any other <a> is unwrapped to plain text. */
export function checkLinks(html: string, links: SiteLinks): { html: string; kept: number; removed: string[] } {
  const base = config.siteUrl;
  const allowed = new Set(links.tools.map(t => base + t.path).concat(links.tools.map(t => base + t.path + '/')));
  links.existingBlogPosts.forEach(p => allowed.add(base + p));
  const country = new Set(links.countries);
  const okPattern = (u: string) => {
    const m = u.match(/^(?:https?:\/\/[^/]+)?\/(timezone|holidays)\/([a-z-]+)\/?$/);
    if (m) return country.has(m[2]);
    const n = u.match(/^(?:https?:\/\/[^/]+)?\/time-zone-(ahead|behind)\/(\d{1,2})\/?$/);
    return !!n && Number(n[2]) >= 1 && Number(n[2]) <= 12;
  };
  let kept = 0; const removed: string[] = [];
  const out = html.replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (_m, href: string, text: string) => {
    const u = href.replace(/&amp;/g, '&').replace(/[?#].*$/, '');
    const abs = u.startsWith('/') ? base + u : u;
    if (allowed.has(abs) || (abs.startsWith(base) && okPattern(abs.slice(base.length)))) { kept++; return `<a href="${esc(abs)}">${text}</a>`; }
    removed.push(href);
    return text;
  });
  return { html: out.replace(/<a>([\s\S]*?)<\/a>/g, '$1'), kept, removed };
}

function ctaBlock(plan: Plan): string {
  const s = config.siteUrl;
  if (plan.pair) {
    return `<blockquote><p><strong>Need an exact time?</strong> Use the free <a href="${s}/calculator">${config.brandName} time zone converter</a> to convert any ${esc(plan.pair.a.name)} time to ${esc(plan.pair.b.name)}, or open the <a href="${s}/planner">meeting planner</a> to find a slot that works for both cities.</p></blockquote>`;
  }
  return `<blockquote><p><strong>Try it free:</strong> compare cities with the <a href="${s}/calculator">${config.brandName} time zone converter</a> or find a time that works for everyone with the <a href="${s}/planner">meeting planner</a>.</p></blockquote>`;
}

function faqHtml(faq: { q: string; a: string }[]): string {
  if (!faq.length) return '';
  const items = faq.map(f => `<h3>${esc(f.q)}</h3>\n<p>${esc(f.a)}</p>`).join('\n');
  const schema = config.faqSchema
    ? `\n<!-- wp:html --><script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      }).replace(/</g, '\\u003c')}</script><!-- /wp:html -->`
    : '';
  return `<h2>Frequently asked questions</h2>\n${items}${schema}`;
}

function mock(plan: Plan): any {
  const t = plan.pair ? `${plan.pair.a.name} to ${plan.pair.b.name} Time Difference Guide` : plan.city ? `${plan.city.name} Time Zone Explained` : 'Mock Time Zone Article';
  const para = '<p>This is mock content used to test the pipeline without calling an AI model. It contains enough words to pass the length check so the WordPress publishing, featured image and history steps can be verified end to end.</p>';
  return {
    title: t, slug: slugify(t), focusKeyword: plan.focusHint ?? 'time zone', metaDescription: `Mock meta description for ${t}, used only in local testing of the WordPress auto-blog agent pipeline.`,
    excerpt: `Mock excerpt for ${t}.`, tags: ['time zones', 'mock'], imageHeadline: t, imageSubline: 'Quick answer, table and tips', imageAlt: `${t} featured image`,
    bodyHtml: `<p><strong>Quick answer:</strong> mock.</p>\n[[TABLE]]\n<h2>How it works</h2>${para.repeat(30)}<p>See the <a href="${config.siteUrl}/planner">meeting planner</a> and <a href="https://evil.example.com">bad link</a>.</p><script>alert(1)</script>`,
    faq: [{ q: 'Is this a mock?', a: 'Yes, this answer is only used for local testing.' }],
  };
}

export async function writeArticle(plan: Plan, date: string, avoid: string[]): Promise<Article> {
  const links = await siteLinks();
  let lastErr: Error | undefined;
  let retryNote = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const raw = config.mockLlm ? mock(plan) : extractJson(await complete(SYSTEM, userPrompt(plan, date, avoid, links, retryNote)));
      const article = validate(raw, plan, links);
      if (article.words < config.minWords * 0.85 && !config.mockLlm) {
        retryNote = `\nIMPORTANT: your previous draft had only ${article.words} words. Write a fuller article with more practical depth (at least ${config.minWords} words).\n`;
        throw new Error(`Article too short (${article.words} words)`);
      }
      return article;
    } catch (e) {
      lastErr = e as Error;
      console.warn(`Attempt ${attempt} failed: ${lastErr.message}`);
    }
  }
  throw lastErr!;
}

function validate(raw: any, plan: Plan, links: SiteLinks): Article {
  const title = clamp(raw.title, 70);
  if (title.length < 15) throw new Error('Missing title');
  let body = sanitize(String(raw.bodyHtml ?? ''));
  if (wordCount(body) < 200) throw new Error('Body missing or tiny');

  // Remove any FAQ section the model wrote anyway (we render our own)
  body = body.replace(/<h2>\s*(?:FAQs?|Frequently asked questions)[\s\S]*$/i, '');

  const checked = checkLinks(body, links);
  if (checked.removed.length) console.log(`Removed ${checked.removed.length} unknown link(s): ${checked.removed.join(', ')}`);
  body = checked.html;

  const words = wordCount(body);
  if (plan.tableHtml) {
    body = /\[\[TABLE\]\]/.test(body)
      ? body.replace(/(?:<p>\s*)?\[\[TABLE\]\](?:\s*<\/p>)?/, plan.tableHtml).replace(/\[\[TABLE\]\]/g, '')
      : body.replace(/(<\/p>)/, `$1\n${plan.tableHtml}`);
  } else body = body.replace(/\[\[TABLE\]\]/g, '');

  const faq = (Array.isArray(raw.faq) ? raw.faq : [])
    .map((f: any) => ({ q: clamp(f?.q, 160), a: clamp(f?.a, 700) }))
    .filter((f: any) => f.q.length > 8 && f.a.length > 20).slice(0, 6);

  // CTA after roughly the middle H2, plus FAQ at the end
  const h2s = [...body.matchAll(/<h2>/g)].map(m => m.index!);
  const mid = h2s[Math.floor(h2s.length / 2)];
  body = mid ? body.slice(0, mid) + ctaBlock(plan) + '\n' + body.slice(mid) : body + ctaBlock(plan);
  body += '\n' + faqHtml(faq);

  const tags = [...new Set((Array.isArray(raw.tags) ? raw.tags : []).map((t: unknown) => clamp(t, 40).toLowerCase()).filter(Boolean))].slice(0, 6) as string[];

  return {
    title,
    slug: slugify(String(raw.slug || title)) || slugify(title),
    focusKeyword: clamp(raw.focusKeyword || plan.focusHint || title, 80),
    metaDescription: clamp(raw.metaDescription, 160),
    excerpt: clamp(raw.excerpt || raw.metaDescription, 260),
    tags,
    category: plan.pillar.category,
    imageHeadline: clamp(raw.imageHeadline || title, 48),
    imageSubline: clamp(raw.imageSubline, 80),
    imageAlt: clamp(raw.imageAlt || title, 125),
    html: body.trim(),
    faq,
    words,
  };
}
