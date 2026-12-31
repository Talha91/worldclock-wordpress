# word-timezone.com — daily WordPress blog agent

GitHub Actions publishes **one SEO blog post per day** to the blog of [WordTimezone](https://word-timezone.com/), a free world clock, time zone converter and meeting planner, fully automatic.

Each run:
1. **Plans a topic** (no repeats, tracked in `data/history.json` + titles already on WordPress):
   | Day (PKT) | Content type | Example |
   |---|---|---|
   | Sun, Tue, Thu, Sat | **City-pair time difference** (long-tail search traffic) | "Karachi to New York Time Difference" |
   | Wed (+ Sat alternate) | **City time zone guide** / evergreen explainer | "Kathmandu Time Zone (NPT, UTC+5:45)" |
   | Mon | Remote work & meetings | "Running a standup across India, UK and US" |
   | Fri | Daylight saving time / travel | "What the March clock change means for India–US calls" |

   Topics in `data/topics.txt` always go first (paste ideas from Search Console / Google Trends).
2. **Computes verified time facts in code** (IANA tz data): offsets, differences, DST dates, office-hour overlap. The AI may only use these numbers; the hour-by-hour conversion table is rendered by code, so it is never wrong.
3. **Writes a 1,000–1,700 word article** with Gemini or Claude: quick answer, H2/H3 structure, FAQ (+ FAQPage schema), meta description, focus keyword, tags.
4. **Checks the HTML**: allow-list sanitizer; internal links only to real word-timezone.com pages (`data/site-links.json`, taken from the sitemap); anything else is unlinked.
5. Renders a **branded 1200×630 featured image**, uploads it, creates the post in the right category, and commits history back to the repo.

## Setup (one time, ~10 minutes)

### 1. WordPress Application Password
WordPress admin → **Users → Profile → Application Passwords** → name it `GitHub blog bot` → **Add** → copy the password (`xxxx xxxx xxxx ...`).
Use an Administrator or Editor account.

### 2. Namecheap / Apache: let the Authorization header through
On shared hosting the login header is often stripped (you get `401 rest_not_logged_in`). Add this at the **top** of the `.htaccess` in your WordPress folder:

```apache
SetEnvIf Authorization "(.*)" HTTP_AUTHORIZATION=$1
```

If a security plugin (Wordfence, iThemes, etc.) disables the REST API or Application Passwords, allow them for this user.

### 3. GitHub repo settings → Secrets and variables → Actions

**Secrets**
| Name | Value |
|---|---|
| `WP_USER` | your WordPress username |
| `WP_APP_PASSWORD` | the application password from step 1 |
| `GEMINI_API_KEY` *or* `ANTHROPIC_API_KEY` | AI key (Gemini is used automatically if only that one is set) |

**Variables**
| Name | Value |
|---|---|
| `WP_URL` | the folder WordPress is installed in, **no trailing slash**, e.g. `https://word-timezone.com/blog` (open `WP_URL/wp-json/` in a browser — it should show JSON) |
| `POST_STATUS` *(optional)* | `publish` (default) or `draft` to review first |
| `MIN_WORDS`, `POST_LANGUAGE`, `WP_AUTHOR_ID`, `GEMINI_TEXT_MODEL`, `ANTHROPIC_MODEL` *(optional)* | |

> ⚠️ The React site already has its own `/blog/...` pages. If WordPress is also at `/blog`, make sure the server routes `/blog/*` to WordPress, or install WordPress in another folder/subdomain (e.g. `/articles` or `blog.word-timezone.com`) and set `WP_URL` to that.

### 4. Test → preview → go live
**Actions → Daily blog post → Run workflow**
1. `mode: check` — confirms login and permissions (publishes nothing).
2. `mode: dry_run` — writes an article; download the **post-preview** artifact (`post.html` + `featured.png`) to review.
3. `mode: publish` — publishes one post now.

After that it runs **every day at 8:37 AM Pakistan time** (`cron: '37 3 * * *'` in `.github/workflows/daily-post.yml`). A day that already has a post is skipped, so re-runs never double-post.

## Optional: Yoast / Rank Math meta description
Upload `wordpress/wtz-autoblog-seo.php` to `wp-content/mu-plugins/` (create the folder). The agent then fills the SEO plugin's meta description and focus keyword. Without it, the post excerpt is still set.

## Control the content
- **Queue a topic:** add a line to `data/topics.txt`, e.g. `dst: How the US clock change affects Pakistan–US meetings`. Prefixes: `guide:`, `meetings:`, `dst:`, `travel:`.
- **Add cities / pairs:** edit `CITIES` in `src/facts.ts` (weight = priority).
- **Add internal links:** edit `data/site-links.json` (only listed pages can be linked).
- **Force a type for one run:** workflow input `pillar`.

## Local run
```bash
npm install
cp .env.example .env   # fill in
npm run check          # test WordPress login
npm run mock           # whole pipeline with fake AI text, nothing published
npm run dry            # real AI article, preview in out/, nothing published
npm start              # publish
```
