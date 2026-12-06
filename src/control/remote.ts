// Bridge between the control window and the phone remote server in the Windows app.
import { useEffect, useRef } from 'react';
import type { Library, Slide } from '../types';
import type { Ctl, Deck } from './ControlApp';
import { itemTitle } from './itemSlides';

export interface RemoteStatus {
  on: boolean;
  port: number;
  pin: string;
  urls: string[];
  clients: number;
  overlay: { key: string; base: string; lan: string[]; clients: number } | null;
}

declare global {
  interface Window {
    spRemote?: {
      status(): Promise<RemoteStatus>;
      start(port?: number): Promise<RemoteStatus>;
      stop(): Promise<RemoteStatus>;
      push(state: unknown): void;
      pushLive(state: unknown): void;
      startOverlay(): Promise<RemoteStatus>;
      stopOverlay(): Promise<RemoteStatus>;
      newOverlayKey(): Promise<RemoteStatus>;
      onCommand(cb: (c: RemoteCmd) => void): () => void;
    };
  }
}

export interface RemoteCmd {
  type: 'next' | 'prev' | 'goto' | 'item' | 'black' | 'hideText' | 'clear' | 'stageMessage' | 'notesPage' | 'previewToLive';
  itemId?: string;
  index?: number;
  text?: string;
  dir?: 1 | -1;
}

function slideText(s: Slide): string {
  if (s.kind === 'scripture') return `${s.text ?? ''}${s.reference ? `\n— ${s.reference}` : ''}`;
  if (s.text) return s.text.replace(/\*\*|__|\*/g, '');
  if (s.kind === 'media') return '(picture or video)';
  if (s.kind === 'countdown') return '(countdown)';
  if (s.kind === 'giving') return '(giving details)';
  if (s.kind === 'camera') return '(camera)';
  if (s.kind === 'trivia') return s.trivia ? `${s.trivia.q}${s.trivia.reveal ? `\nAnswer: ${s.trivia.answer}` : ''}` : '(trivia)';
  return s.label ?? '';
}

function deckState(d: Deck | null) {
  if (!d) return null;
  return { itemId: d.item.id, title: d.title, index: d.index, slides: d.slides.map((s) => ({ label: s.label ?? '', text: slideText(s) })) };
}

export function remoteState(ctl: Ctl, lib: Library) {
  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  return {
    service: svc ? { name: svc.name, items: svc.items.map((i) => ({ id: i.id, title: itemTitle(i, lib), kind: i.type, header: i.type === 'header' })) } : null,
    live: deckState(ctl.live),
    preview: ctl.preview ? { title: ctl.preview.title } : null,
    flags: ctl.flags,
    notes: ctl.notes,
    stageMessage: ctl.stageMessage,
    timer: ctl.timer,
  };
}

/** Push state to phones whenever it changes, and carry out their commands. */
export function useRemoteBridge(ctl: Ctl, lib: Library) {
  const ref = useRef({ ctl, lib });
  ref.current = { ctl, lib };
  const sp = window.spRemote;

  const last = useRef('');
  useEffect(() => {
    if (!sp) return;
    const json = JSON.stringify(remoteState(ctl, lib));
    if (json === last.current) return;
    last.current = json;
    sp.push(JSON.parse(json));
  });

  useEffect(() => {
    if (!sp) return;
    return sp.onCommand((c) => {
      const { ctl: k, lib: l } = ref.current;
      switch (c.type) {
        case 'next':
          return k.step(1);
        case 'prev':
          return k.step(-1);
        case 'goto':
          if (k.live && c.index !== undefined) void k.toLive(k.live.item, Math.max(0, Math.min(c.index, k.live.slides.length - 1)), k.live.inService);
          return;
        case 'item': {
          const svc = l.services.find((s) => s.id === l.currentServiceId);
          const item = svc?.items.find((i) => i.id === c.itemId);
          if (item && item.type !== 'header') {
            k.select(item, true);
            void k.toLive(item, 0, true);
          }
          return;
        }
        case 'black':
          return k.setFlags({ black: !k.flags.black });
        case 'hideText':
          return k.setFlags({ hideText: !k.flags.hideText });
        case 'clear':
          return k.clearAll();
        case 'previewToLive':
          return k.previewToLive();
        case 'stageMessage':
          return k.setStageMessage(c.text ?? '');
        case 'notesPage':
          return k.setNotes({ page: k.notes.page + (c.dir ?? 1) });
      }
    });
  }, [sp]);
}
