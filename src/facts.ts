/**
 * Verified time-zone numbers computed in code (IANA tz data via Intl). The model is told these are the
 * ONLY allowed source for offsets, differences and DST dates; tables are rendered by code, not the model.
 */
import { offsetMinutes } from './timefacts.js';

export interface City { name: string; country: string; countrySlug?: string; tz: string; weight: number }

/** Cities used for automatic "X to Y time difference" and "time zone in X" articles. weight = audience priority. */
export const CITIES: City[] = [
  { name: 'New York', country: 'United States', countrySlug: 'united-states', tz: 'America/New_York', weight: 10 },
  { name: 'Los Angeles', country: 'United States', countrySlug: 'united-states', tz: 'America/Los_Angeles', weight: 8 },
  { name: 'Chicago', country: 'United States', countrySlug: 'united-states', tz: 'America/Chicago', weight: 7 },
  { name: 'Denver', country: 'United States', countrySlug: 'united-states', tz: 'America/Denver', weight: 4 },
  { name: 'Toronto', country: 'Canada', countrySlug: 'canada', tz: 'America/Toronto', weight: 6 },
  { name: 'Vancouver', country: 'Canada', countrySlug: 'canada', tz: 'America/Vancouver', weight: 4 },
  { name: 'London', country: 'United Kingdom', countrySlug: 'united-kingdom', tz: 'Europe/London', weight: 9 },
  { name: 'Berlin', country: 'Germany', countrySlug: 'germany', tz: 'Europe/Berlin', weight: 6 },
  { name: 'Paris', country: 'France', countrySlug: 'france', tz: 'Europe/Paris', weight: 5 },
  { name: 'Istanbul', country: 'Türkiye', countrySlug: 'turkiye', tz: 'Europe/Istanbul', weight: 4 },
  { name: 'Dubai', country: 'United Arab Emirates', countrySlug: 'united-arab-emirates', tz: 'Asia/Dubai', weight: 8 },
  { name: 'Riyadh', country: 'Saudi Arabia', countrySlug: 'saudi-arabia', tz: 'Asia/Riyadh', weight: 6 },
  { name: 'Doha', country: 'Qatar', countrySlug: 'qatar', tz: 'Asia/Qatar', weight: 4 },
  { name: 'Karachi', country: 'Pakistan', countrySlug: 'pakistan', tz: 'Asia/Karachi', weight: 8 },
  { name: 'New Delhi', country: 'India', countrySlug: 'india', tz: 'Asia/Kolkata', weight: 10 },
  { name: 'Dhaka', country: 'Bangladesh', countrySlug: 'bangladesh', tz: 'Asia/Dhaka', weight: 5 },
  { name: 'Kathmandu', country: 'Nepal', countrySlug: 'nepal', tz: 'Asia/Kathmandu', weight: 3 },
  { name: 'Singapore', country: 'Singapore', countrySlug: 'singapore', tz: 'Asia/Singapore', weight: 6 },
  { name: 'Manila', country: 'Philippines', countrySlug: 'philippines', tz: 'Asia/Manila', weight: 6 },
  { name: 'Jakarta', country: 'Indonesia', countrySlug: 'indonesia', tz: 'Asia/Jakarta', weight: 4 },
  { name: 'Beijing', country: 'China', countrySlug: 'china', tz: 'Asia/Shanghai', weight: 5 },
  { name: 'Tokyo', country: 'Japan', countrySlug: 'japan', tz: 'Asia/Tokyo', weight: 6 },
  { name: 'Sydney', country: 'Australia', countrySlug: 'australia', tz: 'Australia/Sydney', weight: 7 },
  { name: 'Auckland', country: 'New Zealand', countrySlug: 'new-zealand', tz: 'Pacific/Auckland', weight: 3 },
  { name: 'Lagos', country: 'Nigeria', countrySlug: 'nigeria', tz: 'Africa/Lagos', weight: 4 },
  { name: 'Johannesburg', country: 'South Africa', countrySlug: 'south-africa', tz: 'Africa/Johannesburg', weight: 3 },
  { name: 'São Paulo', country: 'Brazil', countrySlug: 'brazil', tz: 'America/Sao_Paulo', weight: 4 },
  { name: 'Mexico City', country: 'Mexico', countrySlug: 'mexico', tz: 'America/Mexico_City', weight: 4 },
];

export const cityByTz = (tz: string) => CITIES.find(c => c.tz === tz);

export const fmtOffset = (m: number) => {
  const s = m < 0 ? '-' : '+'; const a = Math.abs(m);
  return `UTC${s}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`;
};
export const fmtDiff = (m: number) => {
  const a = Math.abs(m); const hrs = Math.floor(a / 60), min = a % 60;
  if (!hrs) return `${min} minutes`;
  return `${hrs} hour${hrs === 1 ? '' : 's'}${min ? ` ${min} minutes` : ''}`;
};

const SPECIAL_ABBR: Record<string, string> = {
  'Asia/Kolkata': 'IST', 'Asia/Karachi': 'PKT', 'Asia/Dubai': 'GST', 'Asia/Singapore': 'SGT', 'Asia/Tokyo': 'JST',
  'America/Sao_Paulo': 'BRT', 'Asia/Dhaka': 'BST (Bangladesh)', 'Asia/Kathmandu': 'NPT', 'Asia/Manila': 'PHT',
  'Asia/Jakarta': 'WIB', 'Asia/Shanghai': 'CST (China)', 'Asia/Riyadh': 'AST (Arabia)', 'Asia/Qatar': 'AST (Arabia)',
  'Africa/Lagos': 'WAT', 'Africa/Johannesburg': 'SAST', 'Europe/Istanbul': 'TRT', UTC: 'UTC',
};

export function abbr(zone: string, at: Date): string {
  if (SPECIAL_ABBR[zone]) return SPECIAL_ABBR[zone];
  const o = offsetMinutes(zone, at);
  if (zone === 'Europe/London') return o ? 'BST' : 'GMT';
  if (zone === 'Europe/Berlin' || zone === 'Europe/Paris') return o === 120 ? 'CEST' : 'CET';
  if (zone === 'Australia/Sydney') return o === 660 ? 'AEDT' : 'AEST';
  if (zone === 'Pacific/Auckland') return o === 780 ? 'NZDT' : 'NZST';
  const n = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(at).find(p => p.type === 'timeZoneName')?.value ?? '';
  return /GMT|UTC/.test(n) || !n ? fmtOffset(o) : n;
}

/** "9:00 AM" for minutes since midnight (any integer; wraps). */
export function clock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const dayShift = (min: number) => (min >= 1440 ? ' (next day)' : min < 0 ? ' (previous day)' : '');

export function observesDst(zone: string, year: number): boolean {
  return offsetMinutes(zone, new Date(Date.UTC(year, 0, 15, 12))) !== offsetMinutes(zone, new Date(Date.UTC(year, 6, 15, 12)));
}

/** Offset changes for one zone in the next `days` days (local date of the change). */
export function transitions(zone: string, from: Date, days = 366) {
  const out: { date: string; from: string; to: string }[] = [];
  let prev = offsetMinutes(zone, from);
  for (let hr = 1; hr <= days * 24; hr++) {
    const at = new Date(from.getTime() + hr * 3600_000);
    const cur = offsetMinutes(zone, at);
    if (cur !== prev) {
      const local = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
      out.push({ date: local, from: fmtOffset(prev), to: fmtOffset(cur) });
      prev = cur;
    }
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------------- City pair ----------------

export interface PairFacts { a: City; b: City; text: string; tableHtml: string; diffLabel: string }

export function pairFacts(a: City, b: City, date: string): PairFacts {
  const at = new Date(`${date}T12:00:00Z`);
  const year = at.getUTCFullYear();
  const oa = offsetMinutes(a.tz, at), ob = offsetMinutes(b.tz, at);
  const d = ob - oa; // minutes B is ahead of A
  const rel = d === 0 ? `${a.name} and ${b.name} are on the same time`
    : `${b.name} is ${fmtDiff(d)} ${d > 0 ? 'ahead of' : 'behind'} ${a.name}`;

  const diffAt = (m: number) => { const t = new Date(Date.UTC(year, m, 15, 12)); return offsetMinutes(b.tz, t) - offsetMinutes(a.tz, t); };
  const diffs = [...new Set(Array.from({ length: 12 }, (_, m) => diffAt(m)))];
  const varies = diffs.length > 1;

  const tA = transitions(a.tz, at), tB = transitions(b.tz, at);
  const trLines = [
    ...tA.map(t => `- ${t.date}: ${a.name} changes ${t.from} → ${t.to}`),
    ...tB.map(t => `- ${t.date}: ${b.name} changes ${t.from} → ${t.to}`),
  ].sort().join('\n') || '- No clock changes in either city in the next 12 months.';

  // Office-hours overlap (9:00–17:00 local in both), on today's offsets, expressed in A's local time
  const startB_inA = 9 * 60 - d, endB_inA = 17 * 60 - d;
  const s = Math.max(9 * 60, startB_inA), e = Math.min(17 * 60, endB_inA);
  const overlap = e > s
    ? `${clock(s)}–${clock(e)} in ${a.name} = ${clock(s + d)}–${clock(e + d)} in ${b.name} (${fmtDiff(e - s)} of shared 9-to-5 office time)`
    : `No overlap of standard 9 AM–5 PM office hours. Closest workable windows: early morning in ${d > 0 ? a.name : b.name} / evening in ${d > 0 ? b.name : a.name}.`;

  const examples = [8 * 60, 9 * 60, 12 * 60, 17 * 60, 20 * 60].map(m => `- ${clock(m)} in ${a.name} = ${clock(m + d)}${dayShift(m + d)} in ${b.name}`)
    .concat([9 * 60, 17 * 60].map(m => `- ${clock(m)} in ${b.name} = ${clock(m - d)}${dayShift(m - d)} in ${a.name}`)).join('\n');

  const text = `VERIFIED TIME FACTS for ${date} (computed from the IANA tz database; the ONLY allowed source of numbers):
- ${a.name}, ${a.country}: ${abbr(a.tz, at)}, ${fmtOffset(oa)} (IANA ${a.tz}); observes DST: ${observesDst(a.tz, year) ? 'yes' : 'no'}
- ${b.name}, ${b.country}: ${abbr(b.tz, at)}, ${fmtOffset(ob)} (IANA ${b.tz}); observes DST: ${observesDst(b.tz, year) ? 'yes' : 'no'}
- Right now: ${rel}.
- Over the year the difference ${varies ? `CHANGES between ${diffs.map(x => `${fmtDiff(x)} ${x >= 0 ? 'ahead' : 'behind'}`).join(', ')} (${b.name} relative to ${a.name}) because of daylight saving time` : 'stays the same all year (no DST effect)'}.
- Shared office hours today: ${overlap}
Example conversions today:
${examples}
Clock changes in the next 12 months:
${trLines}`;

  const rows = Array.from({ length: 24 }, (_, h) => {
    const m = h * 60 + d;
    return `<tr><td>${clock(h * 60)}</td><td>${clock(m)}${dayShift(m)}</td></tr>`;
  }).join('');
  const tableHtml = `<h2>${esc(a.name)} to ${esc(b.name)} time conversion table</h2>
<p>Hour-by-hour conversion based on current offsets (${esc(abbr(a.tz, at))} ${fmtOffset(oa)} → ${esc(abbr(b.tz, at))} ${fmtOffset(ob)}).${varies ? ' The difference changes when daylight saving time starts or ends, so double-check dates near a clock change.' : ''}</p>
<figure class="wp-block-table"><table><thead><tr><th>${esc(a.name)} (${esc(abbr(a.tz, at))})</th><th>${esc(b.name)} (${esc(abbr(b.tz, at))})</th></tr></thead><tbody>${rows}</tbody></table></figure>`;

  return { a, b, text, tableHtml, diffLabel: d === 0 ? 'Same time' : `${b.name} ${d > 0 ? '+' : '−'}${fmtDiff(d).replace(' hours', 'h').replace(' hour', 'h').replace(' minutes', 'm')}` };
}

// ---------------- Single zone ----------------

const REFERENCE = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Singapore', 'Australia/Sydney'];

export function zoneFacts(c: City, date: string): { text: string; tableHtml: string } {
  const at = new Date(`${date}T12:00:00Z`);
  const year = at.getUTCFullYear();
  const o = offsetMinutes(c.tz, at);
  const jan = offsetMinutes(c.tz, new Date(Date.UTC(year, 0, 15, 12))), jul = offsetMinutes(c.tz, new Date(Date.UTC(year, 6, 15, 12)));
  const tr = transitions(c.tz, at).map(t => `- ${t.date}: ${t.from} → ${t.to}`).join('\n') || '- none in the next 12 months';
  const refs = REFERENCE.filter(z => z !== c.tz).map(z => {
    const oz = offsetMinutes(z, at), d = o - oz;
    const name = z === 'UTC' ? 'UTC' : cityByTz(z)?.name ?? z;
    return { name, z, oz, d };
  });
  const text = `VERIFIED TIME FACTS for ${date} (computed from the IANA tz database; the ONLY allowed source of numbers):
- ${c.name}, ${c.country}: IANA ID ${c.tz}; current abbreviation ${abbr(c.tz, at)}; current offset ${fmtOffset(o)}
- Offset in mid-January ${fmtOffset(jan)}, mid-July ${fmtOffset(jul)} → observes DST: ${jan !== jul ? 'yes' : 'no'}
- Clock changes in the next 12 months:
${tr}
- Today vs other places:
${refs.map(r => `  - ${c.name} is ${r.d === 0 ? 'on the same time as' : `${fmtDiff(r.d)} ${r.d > 0 ? 'ahead of' : 'behind'}`} ${r.name} (${fmtOffset(r.oz)})`).join('\n')}`;

  const rows = refs.map(r => `<tr><td>${esc(r.name)}</td><td>${fmtOffset(r.oz)}</td><td>${r.d === 0 ? 'Same time' : `${fmtDiff(r.d)} ${r.d > 0 ? 'ahead' : 'behind'}`}</td><td>${clock(9 * 60 - r.d)}${dayShift(9 * 60 - r.d)}</td></tr>`).join('');
  const tableHtml = `<h2>${esc(c.name)} time compared with major cities</h2>
<p>Based on today's offsets. "9:00 AM in ${esc(c.name)}" shows the matching local time elsewhere.</p>
<figure class="wp-block-table"><table><thead><tr><th>Place</th><th>Offset</th><th>${esc(c.name)} is…</th><th>When it's 9:00 AM in ${esc(c.name)}</th></tr></thead><tbody>${rows}</tbody></table></figure>`;
  return { text, tableHtml };
}
