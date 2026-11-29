import { readFile, writeFile } from 'node:fs/promises';
import { config } from './config.js';
import type { HistoryEntry } from './history.js';
import { CITIES, pairFacts, zoneFacts, type City } from './facts.js';
import { timeFacts } from './timefacts.js';

export type PillarId = 'pair' | 'zone' | 'guide' | 'meetings' | 'dst' | 'travel';

export interface Pillar { id: PillarId; category: string; goal: string; ideas?: string[] }

export const PILLARS: Record<PillarId, Pillar> = {
  pair: { id: 'pair', category: 'Time Differences', goal: 'Rank for "[city A] to [city B] time" / "time difference between A and B" searches and send readers to the converter.' },
  zone: { id: 'zone', category: 'Time Zone Guides', goal: 'Rank for "what time zone is [city] in" / "[city] time zone" searches.' },
  guide: {
    id: 'guide', category: 'Time Zone Guides', goal: 'Evergreen explainer that answers a common time zone question clearly.',
    ideas: [
      'What does GMT+X / UTC+X mean and how to read offsets',
      'Half-hour and 45-minute time zones (India, Nepal and others) and why they exist',
      'How the International Date Line works and why travellers "lose" a day',
      'IANA time zone IDs (like Asia/Kolkata) explained for developers',
      'Military and nautical time zones (Zulu time) explained',
      'Why China uses one time zone across the whole country',
      '24-hour clock vs 12-hour clock: conversion and when each is used',
      'How smartphones and computers set the time zone automatically',
      'Storing and displaying dates across time zones: best practices for developers',
      'What is Coordinated Universal Time and who keeps it',
      'Countries with the most time zones and why',
      'How to write meeting times in emails so nobody gets confused',
    ],
  },
  meetings: {
    id: 'meetings', category: 'Remote Work & Meetings', goal: 'Practical guide for remote teams, freelancers and clients working across time zones; push the meeting planner.',
    ideas: [
      'Running a weekly standup for a team spread across Asia, Europe and the US',
      'Freelancer guide: working with US clients from South Asia without burning out',
      'Follow-the-sun customer support schedules',
      'Setting a secondary time zone in Google Calendar and Outlook',
      'Async communication habits that reduce cross-time-zone meetings',
      'How to rotate meeting times fairly across time zones',
      'Deadlines across time zones: how to write "end of day" correctly',
      'Booking webinars for a global audience: picking the best time slot',
      'Managing a team in the Gulf region with a Friday–Saturday or Saturday–Sunday weekend',
      'How to plan interviews with candidates in other time zones',
    ],
  },
  dst: {
    id: 'dst', category: 'Daylight Saving Time', goal: 'Timely DST content using the verified upcoming clock changes; explain the effect on meetings and calls.',
    ideas: [
      'The next clock change listed in the facts and what it means for international meetings',
      'Why the India–US time difference changes twice a year',
      'Which countries do not use daylight saving time',
      'How DST in the US, UK/Europe and Australia happens on different dates, and the "shoulder weeks"',
      'Daylight saving time checklist for remote teams',
      'History of daylight saving time and why it is debated',
    ],
  },
  travel: {
    id: 'travel', category: 'Travel & Jet Lag', goal: 'Helpful travel content involving time zones; general wellness tips only, no medical claims.',
    ideas: [
      'Reading flight arrival times when you cross time zones',
      'Calling family back home: best times to call from abroad',
      'Jet lag basics: eastward vs westward travel (general tips, no medical advice)',
      'Crossing the International Date Line on a flight: what happens to the date',
      'Setting your phone and watch when travelling across time zones',
      'Planning a multi-country trip itinerary with different time zones',
    ],
  },
};

/** Weekly calendar (in CONTENT_TZ): city-pair posts most days because they carry the strongest search demand. */
const WEEKDAY: PillarId[][] = [
  /* Sun */ ['pair'],
  /* Mon */ ['meetings'],
  /* Tue */ ['pair'],
  /* Wed */ ['zone', 'guide'],
  /* Thu */ ['pair'],
  /* Fri */ ['dst', 'travel'],
  /* Sat */ ['pair', 'zone'],
];

export interface Plan {
  pillar: Pillar;
  key: string;
  brief: string;          // what to write
  focusHint?: string;     // suggested focus keyword
  facts: string;          // verified facts block
  tableHtml?: string;     // code-rendered table inserted into the article
  pair?: { a: City; b: City; diffLabel: string };
  city?: City;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const localDay = (now: Date) => DAYS.indexOf(new Intl.DateTimeFormat('en-US', { timeZone: config.contentTz, weekday: 'short' }).format(now));
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80);

const pairKey = (a: City, b: City) => `pair:${[a.tz, b.tz].sort().join('|')}`;

function pickPair(used: Set<string>): { a: City; b: City } | undefined {
  const cands: { a: City; b: City; score: number }[] = [];
  for (let i = 0; i < CITIES.length; i++) for (let j = i + 1; j < CITIES.length; j++) {
    const [x, y] = [CITIES[i], CITIES[j]];
    if (x.country === y.country && x.tz === y.tz) continue;
    if (used.has(pairKey(x, y))) continue;
    // Heavier city first in the title ("New York to Karachi" vs "Karachi to New York") is random-ish but stable enough
    const [a, b] = Math.random() < 0.5 ? [x, y] : [y, x];
    cands.push({ a, b, score: x.weight * y.weight + Math.random() * 6 });
  }
  return cands.sort((p, q) => q.score - p.score)[0];
}

function pickZone(used: Set<string>): City | undefined {
  return CITIES.filter(c => !used.has(`zone:${c.tz}`)).sort((p, q) => q.weight - p.weight + (Math.random() - 0.5))[0];
}

const leastRecent = (ids: PillarId[], history: HistoryEntry[]) => {
  const last = new Map<string, number>();
  history.forEach((h, i) => last.set(h.pillar, i));
  return [...ids].sort((a, b) => (last.get(a) ?? -1) - (last.get(b) ?? -1))[0];
};

/** Reads the first active line of data/topics.txt (returns undefined when the queue is empty). */
export async function nextQueued(): Promise<{ line: string; pillar: PillarId; topic: string } | undefined> {
  let raw = '';
  try { raw = await readFile(config.queueFile, 'utf8'); } catch { return undefined; }
  const line = raw.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#'));
  if (!line) return undefined;
  const m = line.match(/^(pair|zone|guide|meetings|dst|travel):\s*(.+)$/i);
  return { line, pillar: (m?.[1].toLowerCase() as PillarId) ?? 'guide', topic: m?.[2] ?? line };
}

export async function consumeQueued(line: string): Promise<void> {
  const raw = await readFile(config.queueFile, 'utf8');
  const lines = raw.split('\n');
  const i = lines.findIndex(l => l.trim() === line);
  if (i >= 0) { lines.splice(i, 1); await writeFile(config.queueFile, lines.join('\n')); }
}

export async function planTopic(history: HistoryEntry[], date: string, now = new Date()): Promise<Plan & { queuedLine?: string }> {
  const used = new Set(history.map(h => h.key));
  const forced = process.env.PILLAR?.trim() as PillarId | undefined;

  const queued = forced ? undefined : await nextQueued();
  if (queued) {
    const pillar = PILLARS[queued.pillar === 'pair' || queued.pillar === 'zone' ? 'guide' : queued.pillar];
    return {
      pillar, key: `queue:${slugify(queued.topic)}`, queuedLine: queued.line,
      brief: `Write about this exact topic requested by the site owner: "${queued.topic}".`,
      facts: timeFacts(date),
    };
  }

  const pillarId = forced && PILLARS[forced] ? forced : leastRecent(WEEKDAY[localDay(now)], history);
  const pillar = PILLARS[pillarId];

  if (pillarId === 'pair') {
    const p = pickPair(used);
    if (p) {
      const f = pairFacts(p.a, p.b, date);
      return {
        pillar, key: pairKey(p.a, p.b), facts: f.text, tableHtml: f.tableHtml, pair: { ...p, diffLabel: f.diffLabel },
        focusHint: `${p.a.name} to ${p.b.name} time`,
        brief: `A complete guide to the time difference between ${p.a.name} (${p.a.country}) and ${p.b.name} (${p.b.country}): the quick answer, how DST affects it (if at all), the best times to call or meet, a conversion table, and practical tips for people who work, study or have family across these two cities.`,
      };
    }
  }
  if (pillarId === 'zone' || pillarId === 'pair') {
    const c = pickZone(used);
    if (c) {
      const f = zoneFacts(c, date);
      return {
        pillar: PILLARS.zone, key: `zone:${c.tz}`, facts: f.text, tableHtml: f.tableHtml, city: c,
        focusHint: `${c.name} time zone`,
        brief: `What time zone is ${c.name}, ${c.country} in: abbreviation, UTC offset, whether it uses daylight saving time, its IANA ID, how it compares with major cities, and tips for scheduling calls with ${c.name}.`,
      };
    }
  }

  const p = PILLARS[pillarId === 'pair' || pillarId === 'zone' ? 'guide' : pillarId];
  const usedIdeas = new Set(history.map(h => h.key));
  const fresh = (p.ideas ?? []).filter(i => !usedIdeas.has(`idea:${slugify(i)}`));
  const ideas = fresh.length ? fresh : p.ideas ?? [];
  const idea = ideas[Math.floor(Math.random() * ideas.length)];
  return {
    pillar: p, key: `idea:${slugify(idea)}`, facts: timeFacts(date),
    brief: `Topic: "${idea}". Pick a specific, search-friendly angle on it that has not been covered by the existing posts listed below.`,
  };
}
