// Save data — one localStorage key, schema-versioned, with the same validation
// the TSP build applies to settings.json (bad values fall back, never crash).

import type { Lang } from '../core/i18n.ts';

export interface SaveData {
  schemaVersion: number;
  bestScore: number;
  lang: Lang;
  muted: boolean;
}

export const SAVE_VERSION = 1;
const KEY = '24points.save';

export function defaultSave(): SaveData {
  return { schemaVersion: SAVE_VERSION, bestScore: 0, lang: 'zh', muted: false };
}

function sanitize(raw: unknown): SaveData {
  const out = defaultSave();
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  if (typeof o.bestScore === 'number' && Number.isFinite(o.bestScore) && o.bestScore >= 0) {
    out.bestScore = Math.floor(o.bestScore);
  }
  if (o.lang === 'zh' || o.lang === 'en') out.lang = o.lang;
  if (typeof o.muted === 'boolean') out.muted = o.muted;
  return out;
}

export class Store {
  private data: SaveData;
  private persistent: boolean;

  constructor() {
    this.data = defaultSave();
    let persistent = true;
    try {
      const raw = globalThis.localStorage?.getItem(KEY);
      if (raw) this.data = sanitize(JSON.parse(raw));
    } catch {
      persistent = false; // file:// in some browsers, private mode, quota
    }
    this.persistent = persistent;
  }

  get value(): Readonly<SaveData> {
    return this.data;
  }

  /** False when the storage backend is unusable and the save lives in memory only. */
  get isPersistent(): boolean {
    return this.persistent;
  }

  update(patch: Partial<SaveData>): void {
    this.data = sanitize({ ...this.data, ...patch });
    this.flush();
  }

  /** Same rule as TSP record_best(): only a strictly higher score is stored. */
  recordBest(score: number): boolean {
    if (score > this.data.bestScore) {
      this.update({ bestScore: score });
      return true;
    }
    return false;
  }

  private flush(): void {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(this.data));
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
  }
}
