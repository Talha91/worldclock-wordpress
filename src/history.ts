import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { config } from './config.js';

export interface HistoryEntry {
  date: string;
  pillar: string;
  key: string;          // unique topic key (e.g. "pair:Asia/Karachi|America/New_York") used to avoid repeats
  title: string;
  slug: string;
  focusKeyword: string;
  postId?: number;
  url?: string;
  status?: string;
  words?: number;
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  try {
    return JSON.parse(await readFile(config.historyFile, 'utf8'));
  } catch {
    return [];
  }
}

export async function saveHistory(entries: HistoryEntry[]): Promise<void> {
  await mkdir(dirname(config.historyFile), { recursive: true });
  await writeFile(config.historyFile, JSON.stringify(entries.slice(-1000), null, 2) + '\n');
}
