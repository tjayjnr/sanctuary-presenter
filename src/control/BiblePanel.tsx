import { useEffect, useMemo, useRef, useState } from 'react';
import { listenSupported, startListening, type Listener } from '../lib/listen';
import type { BibleRef, ServiceItem } from '../types';
import { update, useLib } from '../lib/store';
import { BOOKS, formatRef, loadBible, loadManifest, searchBible, validateRef, type BibleData } from '../lib/bible';
import { findReferences, parseReference } from '../lib/refparser';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { useCtl } from './ControlApp';
import { uid } from '../lib/util';
import { BibleLibraryDialog } from './BibleLibraryDialog';
import { crossRefsFor, loadCrossRefs } from '../lib/scriptureData';
import { searchStories } from '../lib/storySearch';
import { ESV_ID, ensureEsvChapter } from '../lib/esv';
import { Modal } from '../components/Modal';

type Mode = 'browse' | 'search' | 'detect';

export function useBible(id: string) {
  const [bible, setBible] = useState<BibleData | null>(null);
  useEffect(() => {
    let alive = true;
    setBible(null);
    loadBible(id)
      .then((b) => alive && setBible(b))
      .catch(() => toast(`Could not load ${id}`, 'error'));
    return () => {
      alive = false;
    };
  }, [id]);
  return bible;
}

export function BiblePanel() {
  const lib = useLib();
  const ctl = useCtl();
  const version = lib.settings.bibleVersion;
  const bible = useBible(version);
  const [versions, setVersions] = useState<{ id: string; name: string }[]>([]);
  const [mode, setMode] = useState<Mode>('browse');
  const [libOpen, setLibOpen] = useState(false);
  const [esvOpen, setEsvOpen] = useState(false);
  useEffect(() => {
    loadManifest().then(setVersions);
  }, []);

  /** Show a chapter with the given verse selected (so the operator can step through the chapter). */
  const show = (ref: BibleRef, live = false, previewOnly = false) => {
    if (!bible) return;
    const v = validateRef(bible, ref);
    if (!v) return toast(`${formatRef(ref)} is not in this Bible`, 'error');
    const item: ServiceItem = { id: `bible-${v.book}-${v.chapter}-${version}`, type: 'scripture', version, ref: { ...v, verseStart: 1, verseEnd: 999 } };
    const idx = Math.floor((v.verseStart - 1) / Math.max(1, lib.settings.versesPerSlide));
    ctl.select(item, false);
    if (live || (lib.settings.clickGoesLive && !previewOnly)) ctl.toLive(item, idx, false);
    else ctl.toPreview(item, idx, false);
  };

  const addRange = (ref: BibleRef) => {
    if (!bible) return;
    const v = validateRef(bible, ref);
    if (!v) return;
    ctl.addToService({ id: uid('it_'), type: 'scripture', version, ref: v });
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <select
          className="grow"
          value={version}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'ESV' && !lib.settings.esvKey) return setEsvOpen(true);
            update((d) => void (d.settings.bibleVersion = v));
          }}
          aria-label="Bible version"
        >
          <optgroup label="Built in">
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id} · {v.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="With your own key">
            <option value="ESV">ESV · English Standard Version{lib.settings.esvKey ? '' : ' (add key)'}</option>
          </optgroup>
          {lib.settings.installedBibles.length > 0 && (
            <optgroup label="Downloaded">
              {lib.settings.installedBibles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.short} · {v.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <button className="icon-btn" title="More Bible versions (1,500+ to download)" onClick={() => setLibOpen(true)}>
          <Icon name="plus" />
        </button>
        <select
          value={lib.settings.versesPerSlide}
          title="Verses per slide"
          onChange={(e) => update((d) => void (d.settings.versesPerSlide = Number(e.target.value)))}
        >
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n} verse{n > 1 ? 's' : ''}/slide
            </option>
          ))}
        </select>
      </div>
      <div className="seg">
        {(['browse', 'search', 'detect'] as Mode[]).map((m) => (
          <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>
            {m === 'browse' ? 'Browse' : m === 'search' ? 'Word search' : 'Detect verses'}
          </button>
        ))}
      </div>
      {!bible && <div className="empty">Loading {version}…</div>}
      {bible && mode === 'browse' && <Browse bible={bible} onShow={show} onAdd={addRange} />}
      {bible && mode === 'search' && <Search bible={bible} onShow={show} />}
      {bible && mode === 'detect' && <Detect bible={bible} onShow={show} onAdd={addRange} />}
      {libOpen && <BibleLibraryDialog onClose={() => setLibOpen(false)} onEsv={() => (setLibOpen(false), setEsvOpen(true))} />}
      {esvOpen && <EsvKeyDialog onClose={() => setEsvOpen(false)} />}
    </div>
  );
}

function Browse({ bible, onShow, onAdd }: { bible: BibleData; onShow: (r: BibleRef, live?: boolean) => void; onAdd: (r: BibleRef) => void }) {
  const [q, setQ] = useState('');
  const [book, setBook] = useState<number | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const parsed = useMemo(() => (q.trim() ? parseReference(q) : null), [q]);
  const stories = useMemo(() => (!parsed && q.trim().length >= 3 ? searchStories(q) : []), [q, parsed]);
  const openStory = (r: BibleRef, live = false) => {
    setBook(r.book);
    setChapter(r.chapter);
    setRange([r.verseStart, r.verseEnd]);
    onShow(r, live);
  };
  const lib = useLib();
  const order = lib.settings.bookOrder ?? 'canonical';
  const setOrder = (o: 'canonical' | 'alpha') => update((d) => void (d.settings.bookOrder = o));

  const submit = (live: boolean) => {
    if (!parsed) return;
    const r = parsed.ref;
    setBook(r.book);
    setChapter(r.chapter);
    if (!parsed.wholeChapter) setRange([r.verseStart, r.verseEnd]);
    onShow(r, live);
  };

  const esvKey = useLib().settings.esvKey ?? '';
  const [, bump] = useState(0);
  const [esvErr, setEsvErr] = useState('');
  useEffect(() => {
    if (bible.id !== ESV_ID || book === null || chapter === null) return;
    setEsvErr('');
    ensureEsvChapter(esvKey, book, chapter).then(
      () => bump((x) => x + 1),
      (e) => setEsvErr(String(e.message ?? e)),
    );
  }, [bible, book, chapter, esvKey]);
  const verses = book !== null && chapter !== null ? bible.books[book][chapter - 1] ?? [] : [];
  return (
    <>
      <div className="panel-head">
        <div className="search grow">
          <Icon name="book" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="John 3:16, Ps 23, or a story: the ten virgins"
            onKeyDown={(e) => e.key === 'Enter' && (parsed ? submit(e.shiftKey) : stories[0] && openStory(stories[0].ref, e.shiftKey))}
          />
        </div>
        {parsed && (
          <button className="btn sm" onClick={() => onAdd(parsed.ref)} title="Add this passage to the service">
            <Icon name="plus" /> Add
          </button>
        )}
      </div>
      {stories.length > 0 && (
        <div className="story-results">
          <div className="group-label">Stories and passages</div>
          {stories.map((h) => (
            <div key={h.title} className="verse-row story-row" onClick={() => openStory(h.ref)} onDoubleClick={() => openStory(h.ref, true)} title="Click to preview, double-click to go live">
              <span className="story-title">{h.title}</span>
              <span className="vref">{h.refText}</span>
              <button className="icon-btn sm" title="Add the whole passage to the show" onClick={(e) => (e.stopPropagation(), onAdd(h.ref))}>
                <Icon name="plus" size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
      {q && !stories.length && <div className="hint-line">{parsed ? `${formatRef({ ...parsed.ref, verseEnd: parsed.wholeChapter ? parsed.ref.verseStart : parsed.ref.verseEnd })}${parsed.wholeChapter ? ' (whole chapter)' : ''} · Enter = preview, Shift+Enter = live` : 'Keep typing a reference…'}</div>}
      <div className="list bible-browse">
        {book === null && (
          <>
            <div className="book-order">
              <div className="seg">
                <button className={order === 'canonical' ? 'active' : ''} onClick={() => setOrder('canonical')} title="Genesis to Revelation">
                  Bible order
                </button>
                <button className={order === 'alpha' ? 'active' : ''} onClick={() => setOrder('alpha')} title="Alphabetical">
                  A to Z
                </button>
              </div>
            </div>
            {order === 'alpha' ? (
              <div className="book-grid alpha">
                {BOOKS.map((b, i) => ({ b, i }))
                  .sort((x, y) => x.b.name.replace(/^\d\s*/, '').localeCompare(y.b.name.replace(/^\d\s*/, '')) || x.b.name.localeCompare(y.b.name))
                  .map(({ b, i }) => (
                    <button key={b.name} className={`book ${i >= 39 ? 'nt' : ''}`} onClick={() => (setBook(i), setChapter(null))} title={b.name}>
                      {b.name}
                    </button>
                  ))}
              </div>
            ) : (
              <>
                <div className="group-label">Old Testament</div>
                <div className="book-grid">
                  {BOOKS.slice(0, 39).map((b, i) => (
                    <button key={b.name} className="book" onClick={() => (setBook(i), setChapter(null))} title={b.name}>
                      {b.short}
                    </button>
                  ))}
                </div>
                <div className="group-label">New Testament</div>
                <div className="book-grid">
                  {BOOKS.slice(39).map((b, i) => (
                    <button key={b.name} className="book nt" onClick={() => (setBook(i + 39), setChapter(null))} title={b.name}>
                      {b.short}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        {book !== null && chapter === null && (
          <>
            <button className="crumb" onClick={() => setBook(null)}>
              <Icon name="left" size={14} /> {BOOKS[book].name}
            </button>
            <div className="chapter-grid">
              {bible.books[book].map((_, c) => (
                <button key={c} className="book" onClick={() => setChapter(c + 1)}>
                  {c + 1}
                </button>
              ))}
            </div>
          </>
        )}
        {book !== null && chapter !== null && (
          <>
            <div className="crumbs">
              <button className="crumb" onClick={() => setBook(null)}>
                <Icon name="left" size={14} /> Books
              </button>
              <button className="crumb" onClick={() => setChapter(null)}>
                {BOOKS[book].name}
              </button>
              <span className="crumb static">Chapter {chapter}</span>
              <span className="grow" />
              <button className="icon-btn sm" disabled={chapter <= 1} onClick={() => setChapter(chapter - 1)} title="Previous chapter">
                <Icon name="left" size={14} />
              </button>
              <button className="icon-btn sm" disabled={chapter >= bible.books[book].length} onClick={() => setChapter(chapter + 1)} title="Next chapter">
                <Icon name="right" size={14} />
              </button>
            </div>
            {esvErr && <div className="music-err">{esvErr}</div>}
            {verses.map((t, i) => {
              const n = i + 1;
              const inRange = range && n >= range[0] && n <= range[1];
              return (
                <div
                  key={i}
                  className={`verse-row ${inRange ? 'selected' : ''}`}
                  onClick={(e) => {
                    if (e.shiftKey && range) setRange([Math.min(range[0], n), Math.max(range[0], n)]);
                    else setRange([n, n]);
                    onShow({ book, chapter, verseStart: n, verseEnd: n });
                  }}
                  onDoubleClick={() => onShow({ book, chapter, verseStart: n, verseEnd: n }, true)}
                >
                  <span className="vnum">{n}</span>
                  <span>{t || <em className="muted">(not in this translation)</em>}</span>
                </div>
              );
            })}
          </>
        )}
      </div>
      {book !== null && chapter !== null && range && <RelatedVerses bible={bible} refFrom={{ book, chapter, verseStart: range[0], verseEnd: range[0] }} onShow={onShow} onAdd={onAdd} />}
      {book !== null && chapter !== null && range && (
        <div className="panel-foot">
          <span className="muted small grow">Shift+click to select several verses</span>
          <button className="btn sm btn-primary" onClick={() => onAdd({ book, chapter, verseStart: range[0], verseEnd: range[1] })}>
            <Icon name="plus" /> Add {formatRef({ book, chapter, verseStart: range[0], verseEnd: range[1] })}
          </button>
        </div>
      )}
    </>
  );
}

function Search({ bible, onShow }: { bible: BibleData; onShow: (r: BibleRef, live?: boolean) => void }) {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const results = useMemo(() => (term.length >= 3 ? searchBible(bible, term) : []), [bible, term]);
  return (
    <>
      <div className="panel-head">
        <div className="search grow">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setTerm(q)} placeholder="Words, e.g. faith hope love (Enter)" />
        </div>
      </div>
      <div className="list">
        {term && <div className="hint-line">{results.length >= 200 ? 'First 200 matches' : `${results.length} matches`}</div>}
        {results.map((r, i) => (
          <div key={i} className="verse-row" onClick={() => onShow(r.ref)} onDoubleClick={() => onShow(r.ref, true)}>
            <span className="vref">{formatRef(r.ref)}</span>
            <span>{highlight(r.text, term)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function highlight(text: string, term: string) {
  const words = term.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return text;
  const parts = text.split(new RegExp(`(${words.join('|')})`, 'ig'));
  return parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p));
}

/**
 * Verse detection. Phase 1: the operator (or a captioning tool) types/pastes what the preacher says,
 * and references are detected as they appear. Phase 2 feeds this from the microphone automatically.
 */
function Detect({ bible, onShow, onAdd }: { bible: BibleData; onShow: (r: BibleRef, live?: boolean, previewOnly?: boolean) => void; onAdd: (r: BibleRef) => void }) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [listenErr, setListenErr] = useState('');
  const [level, setLevel] = useState(0);
  const [autoPreview, setAutoPreview] = useState(true);
  const listener = useRef<Listener | null>(null);
  useEffect(() => () => listener.current?.stop(), []);
  const toggleListen = async () => {
    if (listener.current) {
      listener.current.stop();
      listener.current = null;
      setListening(false);
      setInterim('');
      setLevel(0);
      return;
    }
    setListenErr('');
    const mode = await listenSupported();
    if (!mode)
      return setListenErr(
        window.spSpeech ? 'Listening uses your OpenAI key. Open Assistant and add an OpenAI key, then try again.' : 'Use Chrome or Edge for listening in the web version, or the Windows app.',
      );
    try {
      listener.current = await startListening({
        onText: (t) => setText((x) => (x + ' ' + t).slice(-4000).trimStart()),
        onInterim: setInterim,
        onError: setListenErr,
        onLevel: setLevel,
      });
      setListening(true);
    } catch (e) {
      setListenErr(String((e as Error).message ?? e));
    }
  };
  const found = useMemo(() => {
    const seen = new Set<string>();
    return findReferences(text)
      .map((f) => ({ ...f, ref: validateRef(bible, f.ref) }))
      .filter((f): f is typeof f & { ref: BibleRef } => !!f.ref)
      .filter((f) => {
        const k = formatRef(f.ref);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .reverse();
  }, [text, bible]);
  // Auto-preview the newest reference heard (never sent live without the operator).
  const lastKey = useRef('');
  useEffect(() => {
    const f = found[0];
    if (!f || !autoPreview || !listening) return;
    const k = formatRef(f.ref);
    if (k === lastKey.current) return;
    lastKey.current = k;
    onShow(f.ref, false, true);
  }, [found, autoPreview, listening, onShow]);
  return (
    <>
      <div className="detect-box">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder={'Type or paste what the preacher is saying.\nFor example: "turn with me to Romans chapter eight verse twenty eight"'}
        />
        <div className="detect-tools">
          <button className={`btn sm ${listening ? 'btn-live' : ''}`} onClick={toggleListen} title="Listen to the preacher through a microphone and pick up Bible references">
            <Icon name="mic" /> {listening ? 'Stop listening' : 'Listen'}
          </button>
          {listening && <span className="mic-level"><span style={{ width: `${Math.min(100, level * 260)}%` }} /></span>}
          <label className="check small" title="Put each newly heard verse in Preview automatically (never straight to the screen)">
            <input type="checkbox" checked={autoPreview} onChange={(e) => setAutoPreview(e.target.checked)} /> Auto-preview
          </label>
          <span className="grow" />
          <button className="btn sm" onClick={() => setText('')}>
            Clear
          </button>
        </div>
        {interim && <div className="detect-interim">{interim}</div>}
        {listenErr && <div className="music-err" style={{ margin: '6px 0 0' }}>{listenErr}</div>}
      </div>
      <div className="list">
        <div className="group-label">Detected ({found.length}) · newest first</div>
        {found.length === 0 && <div className="empty">References like "John 3:16", "first Corinthians thirteen four" or "verse 10" appear here.</div>}
        {found.map((f, i) => (
          <div key={i} className={`detect-row ${i === 0 ? 'newest' : ''}`} onClick={() => onShow(f.ref)} onDoubleClick={() => onShow(f.ref, true)}>
            <div className="detect-ref">
              {formatRef(f.wholeChapter ? { ...f.ref, verseEnd: f.ref.verseStart } : f.ref)}
              {f.wholeChapter && <span className="muted small"> (chapter)</span>}
            </div>
            <div className="detect-text">{bible.books[f.ref.book][f.ref.chapter - 1][f.ref.verseStart - 1]}</div>
            <div className="detect-heard">heard: "{f.match}"</div>
            <span className="row-actions">
              <button className="btn xs btn-live" onClick={(e) => (e.stopPropagation(), onShow(f.ref, true))}>
                Go live
              </button>
              <button className="btn xs" onClick={(e) => (e.stopPropagation(), onAdd(f.ref))}>
                Add
              </button>
            </span>
          </div>
        ))}
      </div>
      {found[0] && <RelatedVerses bible={bible} refFrom={{ ...found[0].ref, verseEnd: found[0].ref.verseStart }} onShow={onShow} onAdd={onAdd} />}
    </>
  );
}

/** Cross references for a verse (OpenBible.info, CC-BY), one click to preview, double-click to go live. */
export function RelatedVerses({ bible, refFrom, onShow, onAdd }: { bible: BibleData; refFrom: BibleRef; onShow: (r: BibleRef, live?: boolean) => void; onAdd: (r: BibleRef) => void }) {
  const [data, setData] = useState<Record<string, string> | null>(null);
  const [open, setOpen] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadCrossRefs().then(setData, () => setFailed(true));
  }, []);
  const refs = data ? crossRefsFor(data, refFrom.book, refFrom.chapter, refFrom.verseStart) : [];
  const title = formatRef(refFrom);
  return (
    <div className={`related ${open ? 'open' : ''}`}>
      <button className="related-head" onClick={() => setOpen(!open)}>
        <Icon name={open ? 'down' : 'up'} size={13} />
        <span>Related to {title}</span>
        <span className="muted small">{data ? refs.length : ''}</span>
      </button>
      {open && (
        <div className="related-list">
          {failed && <div className="empty small">Could not load related verses.</div>}
          {data && refs.length === 0 && <div className="empty small">No related verses listed for {title}.</div>}
          {refs.map((r, i) => {
            const v = validateRef(bible, r);
            if (!v) return null;
            const text = bible.books[v.book][v.chapter - 1].slice(v.verseStart - 1, v.verseEnd).join(' ');
            return (
              <div key={i} className="verse-row related-row" onClick={() => onShow(v)} onDoubleClick={() => onShow(v, true)} title="Click to preview, double-click to go live">
                <span className="vref">{formatRef(v)}</span>
                <span className="related-text">{text}</span>
                <button className="icon-btn sm" title="Add to the show" onClick={(e) => (e.stopPropagation(), onAdd(v))}>
                  <Icon name="plus" size={13} />
                </button>
              </div>
            );
          })}
          {data && refs.length > 0 && <div className="muted xsmall related-credit">Cross references: OpenBible.info (CC BY)</div>}
        </div>
      )}
    </div>
  );
}

function EsvKeyDialog({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const [key, setKey] = useState(lib.settings.esvKey ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const k = key.trim();
    setBusy(true);
    try {
      if (k) await ensureEsvChapter(k, 42, 3);
      update((d) => {
        d.settings.esvKey = k || undefined;
        if (k) d.settings.bibleVersion = ESV_ID;
        else if (d.settings.bibleVersion === ESV_ID) d.settings.bibleVersion = 'KJV';
      });
      toast(k ? 'ESV is ready' : 'ESV key removed');
      onClose();
    } catch (e) {
      toast(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="ESV with your church's key"
      onClose={onClose}
      footer={
        <>
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? 'Checking…' : 'Save'}
          </button>
        </>
      }
    >
      <ol className="steps">
        <li>
          Create a free account at{' '}
          <a href="https://api.esv.org/account/create-application/" target="_blank" rel="noreferrer">
            api.esv.org
          </a>{' '}
          and create an application (non-commercial, for your church).
        </li>
        <li>Copy the API key it gives you and paste it below.</li>
      </ol>
      <label className="field">
        <span>ESV API key</span>
        <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="40 letters and numbers" spellCheck={false} />
      </label>
      <p className="muted small">
        Passages are fetched from Crossway when you show them, so an internet connection is needed for ESV. Scripture quotations are from the ESV® Bible, copyright © 2001 by Crossway. NIV, NKJV, NLT, NASB, AMP, CSB and MSG need a licence from their publishers.
      </p>
    </Modal>
  );
}
