import { mkdir, writeFile } from 'node:fs/promises';
import { config } from './config.js';
import { loadHistory, saveHistory } from './history.js';
import { planTopic, consumeQueued } from './topics.js';
import { writeArticle, siteLinks, slugify } from './content.js';
import { renderFeatured } from './image.js';
import * as wp from './wordpress.js';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: config.contentTz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function main() {
  const date = process.env.POST_DATE?.trim() || today();
  const history = await loadHistory();
  const force = process.env.FORCE === 'true';

  if (!force && !config.dryRun && history.some(h => h.date === date && h.postId)) {
    console.log(`Already published a post for ${date}; skipping (set FORCE=true to publish another).`);
    return;
  }

  const plan = await planTopic(history, date);
  console.log(`Plan: [${plan.pillar.id}] ${plan.key}\n${plan.brief}`);

  // Titles to avoid: WordPress (source of truth), local history, and the React site's existing /blog posts
  const links = await siteLinks();
  let wpTitles: string[] = [];
  if (config.wpUrl && config.wpUser && !config.mockLlm) {
    try { wpTitles = await wp.recentTitles(); } catch (e) { if (!config.dryRun) throw e; console.warn(`Could not read WordPress posts: ${(e as Error).message}`); }
  }
  const avoid = [...new Set([...wpTitles, ...history.map(h => h.title).reverse(), ...links.existingBlogPosts.map(p => p.replace('/blog/', '').replace(/-/g, ' '))])];

  const article = await writeArticle(plan, date, avoid);
  console.log(`Article: "${article.title}" (${article.words} words, ${article.faq.length} FAQs) → /${article.slug}`);

  const png = await renderFeatured({
    headline: article.imageHeadline, subline: article.imageSubline, category: article.category,
    badge: plan.pair?.diffLabel,
  });

  await mkdir(config.outDir, { recursive: true });
  await writeFile(`${config.outDir}/featured.png`, png);
  await writeFile(`${config.outDir}/post.json`, JSON.stringify({ plan: { pillar: plan.pillar.id, key: plan.key }, ...article }, null, 2));
  await writeFile(`${config.outDir}/post.html`, `<!doctype html><meta charset="utf-8"><title>${article.title}</title>
<style>body{font-family:system-ui;max-width:760px;margin:40px auto;padding:0 16px;line-height:1.6}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 10px}blockquote{background:#eef7fd;border-left:4px solid #38bdf8;margin:24px 0;padding:4px 16px}</style>
<p style="color:#666">Meta: ${article.metaDescription}<br>Focus: ${article.focusKeyword} · Tags: ${article.tags.join(', ')} · Category: ${article.category}</p>
<img src="featured.png" style="width:100%"><h1>${article.title}</h1>\n${article.html}`);

  if (config.dryRun) {
    console.log(`DRY RUN — nothing published. Preview written to ${config.outDir}/post.html`);
    return;
  }

  let slug = article.slug;
  if (await wp.slugExists(slug)) slug = `${slug}-${date.slice(0, 7)}`.replace(/-+/g, '-');
  if (await wp.slugExists(slug)) throw new Error(`Slug already exists: ${slug}`);

  const media = await wp.uploadImage(png, `${slugify(slug)}.png`, article.imageAlt, article.title);
  const post = await wp.createPost({
    title: article.title, slug, html: article.html, excerpt: article.excerpt, category: article.category, tags: article.tags,
    featuredMedia: media.id, metaDescription: article.metaDescription, focusKeyword: article.focusKeyword,
  });
  console.log(`Published (${post.status}): ${post.link}`);

  history.push({
    date, pillar: plan.pillar.id, key: plan.key, title: article.title, slug, focusKeyword: article.focusKeyword,
    postId: post.id, url: post.link, status: post.status, words: article.words,
  });
  await saveHistory(history);
  if (plan.queuedLine) await consumeQueued(plan.queuedLine);

  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `### ✅ Published: [${article.title}](${post.link})\n\n- Category: ${article.category}\n- Focus keyword: ${article.focusKeyword}\n- Words: ${article.words}\n- Status: ${post.status}\n`, { flag: 'a' });
  }
}

main().catch(e => {
  console.error(e);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Blog post failed::${String((e as Error).message).slice(0, 900).replace(/\n/g, ' ')}`);
  process.exit(1);
});
