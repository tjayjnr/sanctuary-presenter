// Live state is shared between the control window and every output window over a BroadcastChannel.
// All windows load from the same origin, so this works in Electron and in a plain browser.
import type { LiveState } from '../types';

const CHANNEL = 'sanctuary-live';

export const emptyLive = (): LiveState => ({
  rev: 0,
  slide: null,
  theme: null,
  next: null,
  itemTitle: '',
  black: false,
  hideText: false,
  timer: { endsAt: null, remaining: 300, running: false, label: 'Service begins in' },
  stageMessage: '',
  video: { playing: true, seq: 0 },
  outputs: [],
  branding: null,
  redLetter: false,
  alert: null,
  sermon: null,
});

type Msg = { type: 'state'; state: LiveState } | { type: 'hello' };

export function createLiveBus(onMessage: (m: Msg) => void) {
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e) => onMessage(e.data as Msg);
  return {
    send: (m: Msg) => ch.postMessage(m),
    close: () => ch.close(),
  };
}

export function timerRemaining(t: LiveState['timer'], now = Date.now()) {
  return t.running && t.endsAt ? (t.endsAt - now) / 1000 : t.remaining;
}
