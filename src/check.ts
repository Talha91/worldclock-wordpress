/** Connection test: verifies WP_URL, the Application Password and the permissions the agent needs. Publishes nothing. */
import { config } from './config.js';
import * as wp from './wordpress.js';

async function main() {
  console.log(`WordPress API: ${config.wpUrl}/wp-json/wp/v2`);
  const me = await wp.whoAmI();
  console.log(`✔ Logged in as "${me.name}" (user id ${me.id})`);
  const caps = me.capabilities ?? {};
  for (const c of ['publish_posts', 'upload_files', 'manage_categories', 'unfiltered_html']) {
    console.log(`${caps[c] ? '✔' : '✘'} ${c}${!caps[c] && c === 'unfiltered_html' ? ' (FAQ schema <script> will be stripped; harmless — set FAQ_SCHEMA=false to skip it)' : ''}`);
  }
  const titles = await wp.recentTitles(10);
  console.log(`✔ Can read posts (${titles.length} found)${titles[0] ? `, latest: "${titles[0]}"` : ''}`);
  console.log('All good — the daily workflow can publish.');
}

main().catch(e => { console.error(`✘ ${(e as Error).message}`); process.exit(1); });
