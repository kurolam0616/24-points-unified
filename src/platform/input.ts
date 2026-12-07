// Input — every source becomes the same handful of actions.
//
// The TSP build's mapping is the reference (input_manager.py):
//   confirm = A, back = B, remove = X, mute = Y, pause/START = language
//   keyboard: Space confirm, X remove, Tab language, M mute,
//             Enter submit, Backspace undo, Esc clear
// On top of that this edition adds pointer/touch and the Web Gamepad API, both
// reduced to the same actions so the game logic never learns about devices.

export type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'back'
  | 'remove'
  | 'pause'
  | 'mute'
  | 'submit'
  | 'undo'
  | 'clear';

export interface Tap {
  x: number;
  y: number;
}

const KEY_ACTIONS: Record<string, Action> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'confirm',
  Enter: 'submit',
  NumpadEnter: 'submit',
  Backspace: 'undo',
  Escape: 'clear',
  KeyX: 'remove',
  Tab: 'pause',
  KeyM: 'mute',
};

export class Input {
  private queue: Action[] = [];
  private taps: Tap[] = [];
  private prevButtons: boolean[] = [];
  private prevHat: [number, number] = [0, 0];
  private gestureSeen = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly toLogical: (clientX: number, clientY: number) => Tap | null,
    private readonly onFirstGesture: () => void,
  ) {
    this.attach();
  }

  private firstGesture(): void {
    if (this.gestureSeen) return;
    this.gestureSeen = true;
    this.onFirstGesture();
  }

  private attach(): void {
    globalThis.addEventListener('keydown', (e: KeyboardEvent) => {
      const action = KEY_ACTIONS[e.code];
      if (!action) return;
      // Tab would move focus, Space would scroll, arrows would scroll the page.
      e.preventDefault();
      if (e.repeat) return;
      this.firstGesture();
      this.queue.push(action);
    });

    const tapAt = (clientX: number, clientY: number): void => {
      this.firstGesture();
      const p = this.toLogical(clientX, clientY);
      if (p) this.taps.push(p);
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tapAt(e.clientX, e.clientY);
    });

    // Keep the page from bouncing/zooming on mobile while playing.
    this.canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Poll the gamepad once per frame, emitting press edges only. */
  pollGamepad(): void {
    const pads = globalThis.navigator?.getGamepads?.() ?? [];
    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) {
      this.prevButtons = [];
      this.prevHat = [0, 0];
      return;
    }
    const buttons = pad.buttons;
    const edge = (i: number): boolean => {
      const now = Boolean(buttons[i]?.pressed);
      const was = this.prevButtons[i] ?? false;
      this.prevButtons[i] = now;
      return now && !was;
    };

    if (edge(0)) this.queue.push('confirm'); // A / ✕
    if (edge(1)) this.queue.push('back'); // B / ○
    if (edge(2)) this.queue.push('remove'); // X / □
    if (edge(3)) this.queue.push('mute'); // Y / △
    if (edge(9) || edge(7)) this.queue.push('pause'); // Start
    if (edge(12)) this.queue.push('up'); // d-pad
    if (edge(13)) this.queue.push('down');
    if (edge(14)) this.queue.push('left');
    if (edge(15)) this.queue.push('right');

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const hat: [number, number] = [Math.abs(ay) > 0.5 ? Math.sign(ay) : 0, Math.abs(ax) > 0.5 ? Math.sign(ax) : 0];
    if (hat[0] !== this.prevHat[0] || hat[1] !== this.prevHat[1]) {
      if (hat[0] < 0) this.queue.push('up');
      if (hat[0] > 0) this.queue.push('down');
      if (hat[1] < 0) this.queue.push('left');
      if (hat[1] > 0) this.queue.push('right');
      this.prevHat = hat;
    }
    if (this.queue.length) this.firstGesture();
  }

  /** Actions collected since the last call, in order (edge-triggered). */
  drain(): Action[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }

  drainTaps(): Tap[] {
    const out = this.taps;
    this.taps = [];
    return out;
  }
}
