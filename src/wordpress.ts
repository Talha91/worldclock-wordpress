import { config, required } from './config.js';

/** Minimal WordPress REST API client using an Application Password (Users → Profile → Application Passwords). */

const api = () => `${required('WP_URL').replace(/\/+$/, '')}/wp-json/wp/v2`;
const auth = () => 'Basic ' + Buffer.from(`${required('WP_USER')}:${required('WP_APP_PASSWORD').replace(/\s+/g, '')}`).toString('base64');
// Some shared hosts (ModSecurity/Imunify) block requests without a browser-like UA
const UA = 'Mozilla/5.0 (compatible; WordTimezoneBlogAgent/1.0; +https://word-timezone.com)';

async function wp<T = any>(path: string, init: RequestInit = {}, attempt = 1): Promise<T> {
  const res = await fetch(`${api()}${path}`, {
    ...init,
    headers: { Authorization: auth(), 'User-Agent': UA, Accept: 'application/json', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let json: any;
  try { json = text ? JSON.parse(text) : {}; } catch { json = undefined; }
  if (!res.ok || json === undefined) {
    if (attempt < 3 && (res.status >= 500 || res.status === 429)) {
      await new Promise(r => setTimeout(r, 4000 * attempt));
      return wp(path, init, attempt + 1);
    }
    const hint = res.status === 401
      ? ' — check WP_USER / WP_APP_PASSWORD. On Namecheap/Apache also add the Authorization .htaccess rule from the README.'
      : json === undefined ? ` — response was not JSON (firewall/security plugin page?). First bytes: ${text.slice(0, 200)}` : '';
    throw new Error(`WordPress ${init.method ?? 'GET'} ${path} → ${res.status}: ${json?.message ?? json?.code ?? ''}${hint}`);
  }
  return json as T;
}

export async function whoAmI(): Promise<{ id: number; name: string; capabilities?: Record<string, boolean> }> {
  return wp('/users/me?context=edit');
}

export async function recentTitles(n = 100): Promise<string[]> {
  const out: string[] = [];
  for (let page = 1; out.length < n && page <= 3; page++) {
    try {
      const posts = await wp<any[]>(`/posts?per_page=50&page=${page}&status=publish,future,draft&_fields=title,slug&context=edit`);
      out.push(...posts.map(p => p.title?.raw ?? p.title?.rendered ?? p.slug));
      if (posts.length < 50) break;
    } catch (e) {
      if (/rest_post_invalid_page_number/.test((e as Error).message)) break;
      throw e;
    }
  }
  return out;
}

export async function slugExists(slug: string): Promise<boolean> {
  const r = await wp<any[]>(`/posts?slug=${encodeURIComponent(slug)}&status=publish,future,draft,pending,private&_fields=id&context=edit`);
  return r.length > 0;
}

async function termId(tax: 'categories' | 'tags', name: string): Promise<number> {
  const found = await wp<any[]>(`/${tax}?search=${encodeURIComponent(name)}&per_page=100&_fields=id,name`);
  const hit = found.find(t => t.name.toLowerCase() === name.toLowerCase().replace(/&/g, '&amp;') || t.name.toLowerCase() === name.toLowerCase());
  if (hit) return hit.id;
  try {
    const created = await wp<any>(`/${tax}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
    return created.id;
  } catch (e) {
    const m = (e as Error).message.match(/term_exists.*?(\d+)/);
    if (m) return Number(m[1]);
    throw e;
  }
}

export async function uploadImage(png: Buffer, filename: string, alt: string, title: string): Promise<{ id: number; url: string }> {
  const media = await wp<any>('/media', {
    method: 'POST',
    headers: { 'Content-Type': 'image/png', 'Content-Disposition': `attachment; filename="${filename}"` },
    body: new Uint8Array(png),
  });
  await wp(`/media/${media.id}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alt_text: alt, title, caption: '' }),
  }).catch(e => console.warn(`Could not set image alt text: ${(e as Error).message}`));
  return { id: media.id, url: media.source_url };
}

export interface NewPost {
  title: string; slug: string; html: string; excerpt: string; category: string; tags: string[];
  featuredMedia?: number; metaDescription: string; focusKeyword: string; date?: string;
}

export async function createPost(p: NewPost): Promise<{ id: number; link: string; status: string }> {
  const [cat, ...tagIds] = await Promise.all([termId('categories', p.category), ...p.tags.map(t => termId('tags', t))]);
  const body: Record<string, any> = {
    title: p.title, slug: p.slug, content: p.html, excerpt: p.excerpt, status: config.postStatus,
    categories: [cat], tags: tagIds, comment_status: 'open',
    // Picked up by Yoast / Rank Math only when the helper mu-plugin (wordpress/wtz-autoblog-seo.php) is installed; ignored otherwise.
    meta: {
      _yoast_wpseo_metadesc: p.metaDescription, _yoast_wpseo_focuskw: p.focusKeyword,
      rank_math_description: p.metaDescription, rank_math_focus_keyword: p.focusKeyword,
    },
  };
  if (p.featuredMedia) body.featured_media = p.featuredMedia;
  if (config.authorId) body.author = config.authorId;
  if (p.date) body.date = p.date;
  try {
    const r = await wp<any>('/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { id: r.id, link: r.link, status: r.status };
  } catch (e) {
    // Retry without meta if a site rejects unknown/protected meta keys
    if (/meta/i.test((e as Error).message)) {
      delete body.meta;
      const r = await wp<any>('/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { id: r.id, link: r.link, status: r.status };
    }
    throw e;
  }
}
