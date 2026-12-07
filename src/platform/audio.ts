// Sound — the handheld's five WAVs, played through WebAudio.
//
// TSP behaviour kept: nothing ever crashes on audio failure, and all playback is
// silent while muted. The browser adds one rule: the context may only be
// created/resumed after a user gesture, so unlock() is called from the first
// input event.

export type SoundName = 'menu_move' | 'confirm' | 'cancel' | 'correct' | 'wrong' | 'reveal' | 'no_sol' | 'new_best' | 'game_over';

import selectChange from '../assets/sfx/select_change.m4a?url';
import selectConfirm from '../assets/sfx/select_confirm.m4a?url';
import getItem from '../assets/sfx/get_item.m4a?url';
import missionFail from '../assets/sfx/mission_fail.m4a?url';
import missionClear from '../assets/sfx/mission_clear.m4a?url';

const FILES: Record<SoundName, string> = {
  menu_move: selectChange,
  confirm: selectConfirm,
  cancel: selectChange,
  correct: getItem,
  wrong: selectChange,
  reveal: missionFail,
  no_sol: getItem,
  new_best: missionClear,
  game_over: missionFail,
};

/** Per-sound default volume, TSP parity (cancel/wrong are played quieter). */
const VOLUME: Partial<Record<SoundName, number>> = {
  menu_move: 0.35,
  cancel: 0.22,
  wrong: 0.25,
  confirm: 0.5,
  correct: 0.6,
  no_sol: 0.6,
  reveal: 0.7,
  new_best: 0.7,
  game_over: 0.5,
};

export class Sound {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  muted = false;
  private failed = false;

  /** Must be called from a user gesture (pointerdown / keydown). */
  unlock(): void {
    if (this.failed) return;
    try {
      if (!this.ctx) {
        const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          this.failed = true;
          return;
        }
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (this.buffers.size === 0) void this.preload();
    } catch {
      this.failed = true;
    }
  }

  private async preload(): Promise<void> {
    const urls = [...new Set(Object.values(FILES))];
    await Promise.all(urls.map((u) => this.load(u)));
  }

  private load(url: string): Promise<AudioBuffer | null> {
    const cached = this.loading.get(url);
    if (cached) return cached;
    const p = (async () => {
      try {
        const res = await fetch(url);
        const bytes = await res.arrayBuffer();
        const buf = await this.ctx!.decodeAudioData(bytes);
        this.buffers.set(url, buf);
        return buf;
      } catch {
        return null;
      }
    })();
    this.loading.set(url, p);
    return p;
  }

  play(name: SoundName): void {
    if (this.muted || this.failed || !this.ctx) return;
    const url = FILES[name];
    const buf = this.buffers.get(url);
    if (!buf) {
      if (!this.loading.has(url)) void this.load(url);
      return;
    }
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = VOLUME[name] ?? 0.5;
      src.connect(gain).connect(this.ctx.destination);
      src.start();
    } catch {
      /* never let audio take the game down */
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }
}
