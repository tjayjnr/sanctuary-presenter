// Kids church: bright themes, a memory verse game, an easy Bible quiz, fun countdowns,
// and a simple mode that hides the advanced controls for young volunteers.
import { useEffect, useMemo, useState } from 'react';
import type { ServiceItem } from '../types';
import { update, useLib } from '../lib/store';
import { formatRef, getVerses, loadManifest, validateRef } from '../lib/bible';
import { parseReference } from '../lib/refparser';
import { memoryVerseSlides } from '../lib/kids';
import { TRIVIA_BANK } from '../lib/triviaBank';
import { BUILTIN_THEMES } from '../lib/themes';
import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { uid } from '../lib/util';
import { useCtl } from './ControlApp';
import { useBible } from './BiblePanel';

const KID_THEMES = BUILTIN_THEMES.filter((t) => t.id.startsWith('th_kids_'));
const SIMPLE = 'sanctuary-simple-mode';

export function useSimpleMode() {
  const [on, setOn] = useState(() => localStorage.getItem(SIMPLE) === '1');
  useEffect(() => {
    document.body.classList.toggle('simple-mode', on);
    localStorage.setItem(SIMPLE, on ? '1' : '0');
  }, [on]);
  return [on, setOn] as const;
}

function shuffle<T>(xs: T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function KidsPanel({ simple, setSimple }: { simple: boolean; setSimple: (v: boolean) => void }) {
  const lib = useLib();
  const ctl = useCtl();
  const [versions, setVersions] = useState<{ id: string; name: string }[]>([]);
  const [version, setVersion] = useState('BBE');
  const [refText, setRefText] = useState('');
  const [themeId, setThemeId] = useState(KID_THEMES[0]?.id ?? 'th_kids_sunny');
  const bible = useBible(version);
  useEffect(() => void loadManifest().then((m) => setVersions(m)).catch(() => {}), []);

  const memory = useMemo(() => {
    if (!bible || !refText.trim()) return null;
    const f = parseReference(refText);
    const ref = f && validateRef(bible, f.ref.verseEnd >= 999 ? { ...f.ref, verseEnd: f.ref.verseStart } : f.ref);
    if (!ref) return null;
    const text = getVerses(bible, ref).map((v) => v.text).join(' ');
    if (!text) return null;
    const label = `${formatRef(ref)} (${version})`;
    return { label, slides: memoryVerseSlides(text, formatRef(ref), 4) };
  }, [bible, refText, version]);

  const theme = BUILTIN_THEMES.find((t) => t.id === themeId)!;
  const add = (item: ServiceItem) => {
    ctl.addToService(item);
  };
  const easy = TRIVIA_BANK.filter((q) => q.difficulty === 'easy');

  return (
    <div className="designs-panel kids-panel">
      <label className="check kids-simple">
        <input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} />
        <span><b>Simple mode</b><br /><span className="muted small">Big buttons and only the basics, for young volunteers. Turn off here any time.</span></span>
      </label>

      <div className="dz-title">Kids theme</div>
      <div className="kids-themes">
        {KID_THEMES.map((t) => (
          <button key={t.id} className={`kids-theme ${themeId === t.id ? 'active' : ''}`} onClick={() => setThemeId(t.id)} title={t.name}>
            <SlideView slide={{ id: 'p', kind: 'text', text: 'Jesus loves me' }} theme={t} still />
            <span>{t.name.replace(/^Kids: | \(motion\)$/g, '')}</span>
          </button>
        ))}
      </div>
      <button
        className="btn sm wide"
        onClick={() => {
          update((d) => {
            const s = d.services.find((x) => x.id === d.currentServiceId);
            s?.items.forEach((it) => it.type !== 'header' && it.type !== 'media' && it.type !== 'camera' && it.type !== 'deck' && ((it as { themeId?: string }).themeId = themeId));
          });
          toast(`Every item in this service now uses ${theme.name.replace(/ \(motion\)$/, '')}`);
        }}
      >
        <Icon name="palette" size={14} /> Use this theme for the whole service
      </button>

      <div className="dz-title">Memory verse game</div>
      <p className="muted small">Shows the verse, then hides more words each slide until only first letters are left. Kids say it together.</p>
      <div className="dz-row">
        <label className="field" style={{ flex: 2 }}><span>Verse</span><input value={refText} onChange={(e) => setRefText(e.target.value)} placeholder="e.g. Psalm 23:1 or john 3 16" /></label>
        <label className="field"><span>Bible</span>
          <select value={version} onChange={(e) => setVersion(e.target.value)}>
            {versions.map((v) => <option key={v.id} value={v.id}>{v.id}</option>)}
          </select>
        </label>
      </div>
      {refText.trim() && !memory && <p className="muted small">{bible ? 'Type a verse like Psalm 23:1.' : 'Loading the Bible…'}</p>}
      {memory && (
        <>
          <div className="kids-preview"><SlideView slide={{ id: 'm', kind: 'text', text: memory.slides[2] }} theme={theme} still /></div>
          <button className="btn btn-primary sm wide" onClick={() => add({ id: uid('it_'), type: 'slides', title: `Memory verse: ${memory.label}`, body: memory.slides.join('\n---\n'), themeId })}>
            <Icon name="plus" size={14} /> Add memory verse ({memory.slides.length} slides)
          </button>
        </>
      )}

      <div className="dz-title">Bible quiz for kids</div>
      <div className="dz-row">
        {[5, 10].map((n) => (
          <button key={n} className="btn sm" onClick={() => add({ id: uid('it_'), type: 'trivia', title: `Kids Bible quiz (${n})`, questionIds: shuffle(easy).slice(0, n).map((q) => q.id), themeId })}>
            <Icon name="help" size={14} /> {n} easy questions
          </button>
        ))}
      </div>
      <p className="muted small">{easy.length} easy questions. Each click shows the question, the next click shows the answer.</p>

      <div className="dz-title">Fun countdown</div>
      <div className="dz-row">
        {[1, 3, 5, 10].map((m) => (
          <button key={m} className="btn sm" onClick={() => add({ id: uid('it_'), type: 'countdown', seconds: m * 60, label: m <= 3 ? 'Get ready!' : 'Kids church starts in', themeId })}>
            {m} min
          </button>
        ))}
      </div>
      <p className="muted small">Kids songs: search Songs for the ones your church sings, or paste them in with Songs, Paste.</p>
      {lib.services.length === 0 && <p className="muted small">Make a service first in Show.</p>}
    </div>
  );
}
