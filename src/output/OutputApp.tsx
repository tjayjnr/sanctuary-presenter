import { useEffect, useState } from 'react';
import type { LiveState } from '../types';
import { createLiveBus, emptyLive, timerRemaining } from '../lib/live';
import { SlideView } from '../components/SlideView';
import { fmtTime } from '../lib/util';
import { captionTail } from '../lib/captions';

function hashParams() {
  return new URLSearchParams(location.hash.split('?')[1] ?? '');
}

export function useLiveState() {
  const [state, setState] = useState<LiveState>(emptyLive);
  useEffect(() => {
    // Opened by OBS or another program through the app's local server: follow the live feed over HTTP.
    const key = hashParams().get('key');
    if (key) {
      const es = new EventSource(`/api/live?key=${encodeURIComponent(key)}`);
      es.onmessage = (e) => {
        const s = JSON.parse(e.data || '{}');
        if (s && s.outputs) setState(s);
      };
      return () => es.close();
    }
    const bus = createLiveBus((m) => m.type === 'state' && setState(m.state));
    bus.send({ type: 'hello' });
    const retry = setInterval(() => bus.send({ type: 'hello' }), 3000);
    return () => {
      clearInterval(retry);
      bus.close();
    };
  }, []);
  return state;
}

function outputId() {
  const q = location.hash.split('?')[1] ?? '';
  return new URLSearchParams(q).get('id') ?? '';
}

function useHideCursor() {
  useEffect(() => {
    document.body.classList.add('output-body');
    return () => document.body.classList.remove('output-body');
  }, []);
}

/** Audience screen: projector / TV. Also the livestream overlay (with lower=1, transparent=1). */
export function OutputApp() {
  useHideCursor();
  const s = useLiveState();
  const cfg = s.outputs.find((o) => o.id === outputId());
  const q = hashParams();
  const transparent = q.get('transparent') === '1';
  useEffect(() => {
    document.body.classList.toggle('overlay-body', transparent);
  }, [transparent]);
  return (
    <div className={`output-root ${transparent ? 'transparent' : ''}`} onDoubleClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
      <SlideView
        slide={s.slide}
        theme={s.theme}
        black={s.black}
        hideText={s.hideText}
        timer={s.timer}
        video={s.video}
        muted={!cfg?.audio}
        forceLowerThird={q.get('lower') === '1' || cfg?.lowerThird}
        transparent={transparent}
        branding={s.branding}
        redLetter={s.redLetter}
        alert={s.alert}
        captions={s.captions && (outputId() === 'stream' ? s.captions.stream : s.captions.audience) ? s.captions : null}
        className="output-stage"
      />
    </div>
  );
}

/** Stage display: what the worship team / preacher sees. */
export function StageApp() {
  useHideCursor();
  const s = useLiveState();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 250);
    return () => clearInterval(id);
  }, []);
  const rem = timerRemaining(s.timer);
  const timerActive = s.timer.running || rem !== emptyLive().timer.remaining;
  const cur = s.slide;
  const curText =
    cur?.kind === 'media' ? `[${cur.media?.kind === 'video' ? 'Video' : 'Picture'}] ${cur.label ?? ''}` : cur?.kind === 'countdown' ? 'Countdown on screen' : plain(cur?.kind === 'giving' ? 'Giving slide on screen' : cur?.text ?? '');
  const nextText = s.next ? (s.next.kind === 'media' ? `[Media] ${s.next.label ?? ''}` : plain(s.next.text ?? '')) : '';
  return (
    <div className={`stage-root ${s.sermon ? 'with-notes' : ''}`}>
      <div className="stage-top">
        <div className="stage-clock">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
        <div className="stage-item">{s.itemTitle}</div>
        <div className={`stage-timer ${timerActive ? '' : 'idle'} ${rem < 60 ? 'warn' : ''} ${rem < 0 ? 'over' : ''}`}>{fmtTime(rem < 0 ? rem : Math.ceil(rem))}</div>
      </div>
      {s.stageMessage && <div className="stage-message">{s.stageMessage}</div>}
      {s.captions?.stage && (s.captions.original.length > 0 || s.captions.translated.length > 0) && (
        <div className="stage-captions">
          {s.captions.show !== 'translation' && <div>{captionTail(s.captions.original, 220)}</div>}
          {s.captions.show !== 'original' && <div className="caption-tr">{captionTail(s.captions.translated, 220)}</div>}
        </div>
      )}
      {s.sermon && (
        <div className="stage-sermon">
          <div className="stage-label">
            {s.sermon.title || 'Sermon notes'} · page {s.sermon.page + 1} of {s.sermon.pages.length}
          </div>
          <div className="stage-sermon-text">{s.sermon.pages[s.sermon.page]}</div>
        </div>
      )}
      <div className="stage-current">
        {cur?.label && <div className="stage-label">{cur.label}</div>}
        <div className="stage-text">{s.black ? '(screen is black)' : curText}</div>
        {cur?.reference && <div className="stage-ref">{cur.reference}</div>}
      </div>
      <div className="stage-next">
        <div className="stage-label">Next{s.next?.label ? ` · ${s.next.label}` : ''}</div>
        <div className="stage-next-text">{nextText || '—'}</div>
      </div>
      {cur?.notes && <div className="stage-notes">{cur.notes}</div>}
    </div>
  );
}

/** Slide text without the **bold** / *italic* / __underline__ marks. */
function plain(t: string) {
  return t.replace(/\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|\*([^*\n]+?)\*/g, (_, a, b, c) => a ?? b ?? c);
}
