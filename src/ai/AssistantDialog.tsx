import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ServiceItem, Song, Theme } from '../types';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { SlideView } from '../components/SlideView';
import { getLib, update, useLib } from '../lib/store';
import { uid } from '../lib/util';
import { parseSections } from '../lib/songs';
import { formatRef, getVerses, loadBible, validateRef, BOOKS } from '../lib/bible';
import { putFile } from '../lib/webmedia';
import { resolveTheme } from '../lib/themes';
import { useCtl } from '../control/ControlApp';
import { SongEditor } from '../control/SongsPanel';
import { AISettingsDialog } from './AISettingsDialog';
import { CLAUDE_MODELS, OPENAI_MODELS, activeProvider, generateImage, modelFor, runJSON, runText, useKeyStatus, usePrefs, type AIRequest } from './client';
import {
  askTask,
  cleanFlier,
  flierSchema,
  flierTask,
  lyricsSchema,
  lyricsTask,
  lyricsToText,
  scriptureRefs,
  scriptureSchema,
  scriptureTask,
  sermonOutlineText,
  sermonSchema,
  sermonTask,
  sermonToItems,
  slidesSchema,
  slidesTask,
  slidesToItem,
  systemPrompt,
  themeFromResult,
  themeSchema,
  themeTask,
  type FlierSpec,
  type LyricsResult,
  type ScriptureResult,
  type SermonResult,
  type SlidesResult,
  type ThemeResult,
} from './tasks';
import { FLIER_SIZES, renderFlier, type FlierSizeId } from './flier';
import './ai.css';

type Tool = 'slides' | 'lyrics' | 'sermon' | 'scripture' | 'flier' | 'theme' | 'ask';
const TOOLS: { id: Tool; label: string; icon: string; blurb: string }[] = [
  { id: 'slides', label: 'Slides', icon: 'layers', blurb: 'Announcements, welcome slides, teaching points' },
  { id: 'lyrics', label: 'Lyrics', icon: 'music', blurb: 'Clean up and split pasted song lyrics' },
  { id: 'sermon', label: 'Sermon', icon: 'book', blurb: 'Outline with scripture and stage notes' },
  { id: 'scripture', label: 'Scripture', icon: 'search', blurb: 'Find verses by topic or half-remembered words' },
  { id: 'flier', label: 'Flier', icon: 'image', blurb: 'Event fliers for the screen and social media' },
  { id: 'theme', label: 'Theme', icon: 'palette', blurb: 'Slide backgrounds and text styles' },
  { id: 'ask', label: 'Ask', icon: 'sparkle', blurb: 'Ideas, prayers, wording and planning help' },
];

/** Shared runner: busy state, errors, and the request builder for the current provider/model. */
function useRunner() {
  const prefs = usePrefs();
  const keys = useKeyStatus();
  const provider = activeProvider(keys, prefs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async <T,>(fn: (base: Pick<AIRequest, 'provider' | 'model'>) => Promise<T>): Promise<T | null> => {
    if (!provider) {
      setError('Add a Claude or ChatGPT key in AI settings first.');
      return null;
    }
    setBusy(true);
    setError('');
    try {
      return await fn({ provider, model: modelFor(provider, prefs) });
    } catch (e) {
      setError(String((e as Error).message || e));
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { prefs, keys, provider, busy, error, run, sys: (task: string) => systemPrompt(prefs, task) };
}
type Runner = ReturnType<typeof useRunner>;

export function AssistantDialog({ onClose }: { onClose: () => void }) {
  const [tool, setTool] = useState<Tool>('slides');
  const [settings, setSettings] = useState(false);
  const runner = useRunner();
  const { keys, provider, prefs } = runner;
  const modelName = provider ? [...CLAUDE_MODELS, ...OPENAI_MODELS].find((m) => m.id === modelFor(provider, prefs))?.name.replace(/ \(.*\)/, '') ?? modelFor(provider, prefs) : '';

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !settings && document.querySelectorAll('.modal-backdrop').length <= 1 && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, settings]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal ai-modal" role="dialog" aria-label="AI assistant">
        <div className="modal-head">
          <h2>
            <Icon name="wand" /> AI assistant
          </h2>
          <span className="grow" />
          {keys && (
            <button className="btn sm" onClick={() => setSettings(true)} title="Keys, models and church details">
              <Icon name="key" /> {provider ? `Using ${modelName}` : 'Add your AI key'}
            </button>
          )}
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="ai-body">
          <nav className="ai-tools">
            {TOOLS.map((t) => (
              <button key={t.id} className={`ai-tool ${tool === t.id ? 'active' : ''}`} onClick={() => setTool(t.id)}>
                <Icon name={t.icon} />
                <div>
                  <div className="ai-tool-name">{t.label}</div>
                  <div className="ai-tool-blurb">{t.blurb}</div>
                </div>
              </button>
            ))}
          </nav>
          <div className="ai-main">
            {keys && !provider ? (
              <div className="ai-welcome">
                <div className="welcome-mark">✦</div>
                <h3>Connect Claude or ChatGPT</h3>
                <p className="muted">
                  Paste an API key from your church's Anthropic or OpenAI account. Then the assistant can write slides, format lyrics, outline sermons,
                  find scriptures, design fliers and make themes, right here in the app.
                </p>
                <button className="btn btn-primary" onClick={() => setSettings(true)}>
                  <Icon name="key" /> Add a key
                </button>
              </div>
            ) : (
              <ToolBoundary key={tool}>
                {tool === 'slides' && <SlidesTool r={runner} />}
                {tool === 'lyrics' && <LyricsTool r={runner} />}
                {tool === 'sermon' && <SermonTool r={runner} />}
                {tool === 'scripture' && <ScriptureTool r={runner} />}
                {tool === 'flier' && <FlierTool r={runner} />}
                {tool === 'theme' && <ThemeTool r={runner} />}
                {tool === 'ask' && <AskTool r={runner} />}
              </ToolBoundary>
            )}
          </div>
        </div>
        {settings && <AISettingsDialog onClose={() => setSettings(false)} />}
      </div>
    </div>
  );
}

/** If an answer comes back in an unexpected shape, show a message instead of breaking the window. */
class ToolBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="ai-welcome">
        <p className="error-text">The assistant's answer came back in an unexpected shape.</p>
        <button className="btn" onClick={() => this.setState({ failed: false })}>Try again</button>
      </div>
    );
  }
}

// ---------- small shared pieces ----------

function Prompt({ value, onChange, placeholder, onGo, busy, label, rows = 3, examples }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onGo: () => void;
  busy: boolean;
  label: string;
  rows?: number;
  examples?: string[];
}) {
  return (
    <div className="ai-prompt">
      <textarea
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onGo();
        }}
      />
      <div className="row-gap" style={{ marginTop: 8 }}>
        {examples && !value && (
          <div className="chips">
            {examples.map((x) => (
              <button key={x} className="chip" onClick={() => onChange(x)}>{x}</button>
            ))}
          </div>
        )}
        <span className="grow" />
        <span className="muted xsmall">Ctrl+Enter</span>
        <button className="btn btn-primary" disabled={busy || !value.trim()} onClick={onGo}>
          <Icon name="wand" /> {busy ? 'Working…' : label}
        </button>
      </div>
    </div>
  );
}

function Status({ r }: { r: Runner }) {
  if (r.busy) return <div className="ai-busy"><span className="ai-spinner" /> Thinking…</div>;
  if (r.error) return <div className="error-text ai-error">{r.error}</div>;
  return null;
}

function useSampleTheme(): Theme {
  const lib = useLib();
  return resolveTheme(undefined, lib.themes, lib.settings.songThemeId);
}

// ---------- tools ----------

function SlidesTool({ r }: { r: Runner }) {
  const ctl = useCtl();
  const lib = useLib();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SlidesResult | null>(null);
  const item = useMemo(() => (res ? slidesToItem(res) : null), [res]);
  const theme = useSampleTheme();
  const go = async () => {
    const out = await r.run((b) => runJSON<SlidesResult>({ ...b, system: r.sys(slidesTask), prompt: q, schema: slidesSchema }));
    if (out) setRes(out);
  };
  return (
    <>
      <Prompt
        value={q}
        onChange={setQ}
        onGo={go}
        busy={r.busy}
        label="Make slides"
        placeholder="What should the slides say? e.g. Announcements: youth camp registration closes 20 Dec, choir rehearsal Thursday 6pm, new members class after service"
        examples={['Welcome slides for first-time visitors', 'Communion instructions', 'Offering slide with mobile money and bank details placeholders']}
      />
      <Status r={r} />
      {item && res && (
        <div className="ai-result">
          <div className="ai-result-head">
            <input className="grow" value={res.title} onChange={(e) => setRes({ ...res, title: e.target.value })} />
            <button className="btn" onClick={() => ctl.toPreview(item, 0, false)}><Icon name="eye" /> Preview</button>
            <button className="btn btn-primary" onClick={() => ctl.addToService(item)}><Icon name="plus" /> Add to service</button>
          </div>
          <div className="ai-slide-grid">
            {res.slides.map((s, i) => (
              <div key={i} className="ai-slide">
                <SlideView slide={{ id: `ai-${i}`, kind: 'text', text: s.text }} theme={theme} still />
                <textarea
                  rows={3}
                  value={s.text}
                  onChange={(e) => setRes({ ...res, slides: res.slides.map((x, j) => (j === i ? { text: e.target.value } : x)) })}
                />
              </div>
            ))}
          </div>
          <p className="muted small">Edit any slide above before adding. It joins {lib.services.find((s) => s.id === lib.currentServiceId)?.name ?? 'the service'} as one item.</p>
        </div>
      )}
    </>
  );
}

function LyricsTool({ r }: { r: Runner }) {
  const lib = useLib();
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [res, setRes] = useState<LyricsResult | null>(null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Song | null>(null);
  const [target, setTarget] = useState('');
  const go = async () => {
    const out = await r.run((b) =>
      runJSON<LyricsResult>({ ...b, system: r.sys(lyricsTask), prompt: `${title ? `Title: ${title}\n` : ''}Lyrics:\n${q}`, schema: lyricsSchema, effort: 'low' }),
    );
    if (out) {
      setRes(out);
      setText(lyricsToText(out));
      if (!title && out.title) setTitle(out.title);
    }
  };
  const sections = useMemo(() => parseSections(text, 4), [text]);
  return (
    <>
      <div className="grid2">
        <label className="field">
          <span>Song title (optional)</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Way Maker" />
        </label>
        <div className="field">
          <span>Tip</span>
          <div className="muted small" style={{ paddingTop: 6 }}>Paste lyrics from a lyric sheet, website or WhatsApp. Chords and junk are removed. Words are never changed.</div>
        </div>
      </div>
      <Prompt value={q} onChange={setQ} onGo={go} busy={r.busy} label="Format lyrics" rows={8} placeholder="Paste the song lyrics here…" />
      <Status r={r} />
      {res && (
        <div className="ai-result">
          <div className="grid2">
            <label className="field">
              <span>Formatted lyrics (edit freely)</span>
              <textarea className="lyrics" rows={16} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="field">
              <span>{sections.reduce((a, s) => a + s.slides.length, 0)} slides</span>
              <div className="ai-sections">
                {sections.map((s, i) => (
                  <div key={i}>
                    <div className="group-label">{s.label}</div>
                    {s.slides.map((sl, j) => (
                      <pre key={j} className="ai-lyric-slide">{sl}</pre>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="row-gap">
            <button
              className="btn btn-primary"
              onClick={() =>
                setEditing({ id: uid('song_'), title: title || res.title || 'New song', author: res.author, copyright: '', ccli: '', key: '', text, arrangement: '', linesPerSlide: 4, updatedAt: Date.now() })
              }
            >
              <Icon name="plus" /> Save as new song
            </button>
            <span className="muted small">or replace the lyrics of</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">choose a song…</option>
              {lib.songs.map((s) => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </select>
            <button
              className="btn"
              disabled={!target}
              onClick={() => {
                update((d) => {
                  const s = d.songs.find((x) => x.id === target);
                  if (s) Object.assign(s, { text, updatedAt: Date.now() });
                });
                toast('Lyrics updated');
              }}
            >
              Replace
            </button>
          </div>
        </div>
      )}
      {editing && <SongEditor song={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function SermonTool({ r }: { r: Runner }) {
  const ctl = useCtl();
  const lib = useLib();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SermonResult | null>(null);
  const go = async () => {
    const out = await r.run((b) => runJSON<SermonResult>({ ...b, system: r.sys(sermonTask), prompt: q, schema: sermonSchema, effort: 'high' }));
    if (out) setRes(out);
  };
  return (
    <>
      <Prompt
        value={q}
        onChange={setQ}
        onGo={go}
        busy={r.busy}
        label="Write outline"
        placeholder="Topic or passage, length and audience. e.g. 30-minute sermon on John 15 'Abide in me' for a Sunday service, 3 points, practical"
        examples={['Christmas: the meaning of Emmanuel', 'Faith over fear from Mark 4:35-41', 'Youth service: identity in Christ']}
      />
      <Status r={r} />
      {res && (
        <div className="ai-result">
          <div className="ai-result-head">
            <h3 className="grow" style={{ margin: 0 }}>{res.title}</h3>
            <button className="btn" onClick={() => navigator.clipboard.writeText(sermonOutlineText(res)).then(() => toast('Outline copied'))}>
              <Icon name="copy" /> Copy
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                const items = sermonToItems(res, lib.settings.bibleVersion);
                update((d) => d.services.find((s) => s.id === d.currentServiceId)?.items.push(...items));
                toast(`Added ${items.length} items to the service. The outline shows on the stage display.`);
              }}
            >
              <Icon name="plus" /> Add to service
            </button>
          </div>
          <div className="ai-outline">
            <p><b>Text:</b> {res.mainScripture} &nbsp; <b>Big idea:</b> {res.bigIdea}</p>
            <ol>
              {res.points.map((p, i) => (
                <li key={i}>
                  <b>{p.heading}</b> {p.scripture && <span className="pill gold">{p.scripture}</span>}
                  <div className="muted">{p.summary}</div>
                </li>
              ))}
            </ol>
            <p><b>Application:</b> {res.application}</p>
            <p><b>Prayer:</b> <i>{res.prayer}</i></p>
          </div>
          <p className="muted small">
            Adds a header, the main passage and every point's scripture ({lib.settings.bibleVersion}), and slides for the points. The full outline appears as notes on the stage display.
            {res.points.length > 0 && ' '}
            <button className="link-btn" onClick={() => { const it = sermonToItems(res, lib.settings.bibleVersion).find((x) => x.type === 'slides'); if (it) ctl.toPreview(it, 0, false); }}>Preview point slides</button>
          </p>
        </div>
      )}
    </>
  );
}

function ScriptureTool({ r }: { r: Runner }) {
  const ctl = useCtl();
  const lib = useLib();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ item: ServiceItem; title: string; reason: string; text: string }[]>([]);
  const go = async () => {
    const out = await r.run((b) => runJSON<ScriptureResult>({ ...b, system: r.sys(scriptureTask), prompt: q, schema: scriptureSchema, effort: 'low' }));
    if (!out) return;
    const version = getLib().settings.bibleVersion;
    const bible = await loadBible(version);
    const list = scriptureRefs(out)
      .map((x) => {
        const ref = validateRef(bible, x.ref);
        if (!ref) return null;
        const verses = getVerses(bible, ref);
        const item: ServiceItem = { id: uid('it_'), type: 'scripture', version, ref };
        const title = ref.verseEnd >= 999 ? `${BOOKS[ref.book].name} ${ref.chapter}` : formatRef(ref);
        return { item, title, reason: x.reason, text: verses.slice(0, 6).map((v) => `${v.n} ${v.text}`).join(' ') + (verses.length > 6 ? ' …' : '') };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    setFound(list);
    if (!list.length) toast('No usable references came back. Try describing it differently.', 'error');
  };
  return (
    <>
      <Prompt
        value={q}
        onChange={setQ}
        onGo={go}
        busy={r.busy}
        label="Find verses"
        rows={2}
        placeholder={'A topic or the words you remember, e.g. "verses about God\'s faithfulness in hard times" or "the one about eagles\' wings"'}
        examples={['Peace that passes understanding', 'Verses for a wedding', 'Thanksgiving and gratitude']}
      />
      <Status r={r} />
      {found.length > 0 && (
        <div className="ai-result">
          <p className="muted small" style={{ marginTop: 0 }}>Verse text comes from the app's own {lib.settings.bibleVersion} Bible, not from the AI.</p>
          {found.map((f) => (
            <div key={f.item.id} className="ai-verse">
              <div className="ai-verse-head">
                <b>{f.title}</b>
                <span className="muted small grow">{f.reason}</span>
                <button className="btn sm" onClick={() => (ctl.select(f.item, false), ctl.toPreview(f.item, 0, false))}><Icon name="eye" size={14} /> Preview</button>
                <button className="btn sm btn-live" onClick={() => (ctl.select(f.item, false), ctl.toLive(f.item, 0, false))}><Icon name="live" size={14} /> Live</button>
                <button className="btn sm" onClick={() => ctl.addToService({ ...f.item, id: uid('it_') })}><Icon name="plus" size={14} /> Add</button>
              </div>
              <div className="ai-verse-text">{f.text}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function FlierTool({ r }: { r: Runner }) {
  const ctl = useCtl();
  const [q, setQ] = useState('');
  const [spec, setSpec] = useState<FlierSpec | null>(null);
  const [size, setSize] = useState<FlierSizeId>('screen');
  const [useImage, setUseImage] = useState(false);
  const [bgImage, setBgImage] = useState<string | null>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [png, setPng] = useState('');
  const canImage = !!r.keys?.openai.saved;
  const canvasHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    if (!spec) return;
    renderFlier(spec, size, bgImage)
      .then((c) => {
        if (!alive) return;
        setPng(c.toDataURL('image/png'));
      })
      .catch((e) => toast(String(e.message || e), 'error'));
    return () => {
      alive = false;
    };
  }, [spec, size, bgImage]);

  const makeBackground = async (s: FlierSpec) => {
    setImgBusy(true);
    try {
      const sz = FLIER_SIZES.find((x) => x.id === size)!.imageSize;
      setBgImage(await generateImage(`${s.imagePrompt}. Background image for a church event flier. No text, no letters, no words, no logos. Leave calm space for text.`, sz));
    } catch (e) {
      toast(String((e as Error).message), 'error');
    } finally {
      setImgBusy(false);
    }
  };

  const go = async () => {
    const out = await r.run((b) => runJSON<FlierSpec>({ ...b, system: r.sys(flierTask), prompt: q, schema: flierSchema }));
    if (!out) return;
    const s = cleanFlier(out);
    setSpec(s);
    setBgImage(null);
    if (useImage && canImage) makeBackground(s);
  };

  const save = async (addToService: boolean) => {
    if (!png || !spec) return;
    const name = `${spec.headline} flier`;
    const id = uid('med_');
    let url: string;
    if (window.spAI) url = await window.spAI.saveImage(name, png);
    else {
      const blob = await (await fetch(png)).blob();
      await putFile(id, blob).catch(() => toast('Could not store the flier in the browser', 'error'));
      url = URL.createObjectURL(blob);
    }
    update((d) => void d.media.push({ id, name, kind: 'image', url }));
    if (addToService) ctl.addToService({ id: uid('it_'), type: 'media', mediaId: id });
    else toast('Saved to the Media tab');
  };

  const set = (p: Partial<FlierSpec>) => spec && setSpec({ ...spec, ...p });

  return (
    <>
      <Prompt
        value={q}
        onChange={setQ}
        onGo={go}
        busy={r.busy}
        label="Design flier"
        placeholder="Describe the event: name, date, time, place, speakers and the mood. e.g. Carols by Candlelight, Sunday 21 December 6pm, main auditorium, warm gold and deep red, family friendly"
      />
      <div className="row-gap">
        <div className="seg small" style={{ margin: 0 }}>
          {FLIER_SIZES.map((s) => (
            <button key={s.id} className={size === s.id ? 'active' : ''} onClick={() => setSize(s.id)}>{s.name}</button>
          ))}
        </div>
        <label className="toggle small" title={canImage ? '' : 'Needs an OpenAI key'}>
          <input type="checkbox" disabled={!canImage} checked={useImage && canImage} onChange={(e) => setUseImage(e.target.checked)} />
          <span>AI background picture{canImage ? '' : ' (needs OpenAI key)'}</span>
        </label>
      </div>
      <Status r={r} />
      {spec && (
        <div className="ai-result ai-flier">
          <div className="ai-flier-preview" ref={canvasHost}>
            {png ? <img src={png} alt="Flier preview" /> : <div className="loading">Drawing…</div>}
            {imgBusy && <div className="ai-busy overlay"><span className="ai-spinner" /> Painting background…</div>}
          </div>
          <div className="ai-flier-form">
            <label className="field"><span>Headline</span><input value={spec.headline} onChange={(e) => set({ headline: e.target.value })} /></label>
            <label className="field"><span>Tagline</span><input value={spec.subheadline} onChange={(e) => set({ subheadline: e.target.value })} /></label>
            <div className="grid2">
              <label className="field"><span>Date</span><input value={spec.date} onChange={(e) => set({ date: e.target.value })} /></label>
              <label className="field"><span>Time</span><input value={spec.time} onChange={(e) => set({ time: e.target.value })} /></label>
            </div>
            <label className="field"><span>Place</span><input value={spec.location} onChange={(e) => set({ location: e.target.value })} /></label>
            <label className="field"><span>Details (one per line)</span><textarea rows={3} value={spec.details.join('\n')} onChange={(e) => set({ details: e.target.value.split('\n') })} /></label>
            <label className="field"><span>Button text</span><input value={spec.callToAction} onChange={(e) => set({ callToAction: e.target.value })} /></label>
            <div className="grid2">
              <label className="field">
                <span>Layout</span>
                <select value={spec.style} onChange={(e) => set({ style: e.target.value as FlierSpec['style'] })}>
                  {['modern', 'elegant', 'bold', 'warm', 'minimal'].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
              </label>
              <div className="field">
                <span>Colours</span>
                <div className="row-gap" style={{ marginTop: 0 }}>
                  {(['background1', 'background2', 'accent', 'text'] as const).map((k) => (
                    <input key={k} type="color" title={k} value={spec.colors[k]} onChange={(e) => set({ colors: { ...spec.colors, [k]: e.target.value } })} />
                  ))}
                </div>
              </div>
            </div>
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              {canImage && (
                <button className="btn sm" disabled={imgBusy} onClick={() => makeBackground(spec)}><Icon name="image" size={14} /> {bgImage ? 'New picture' : 'Add AI picture'}</button>
              )}
              {bgImage && <button className="btn sm" onClick={() => setBgImage(null)}>Remove picture</button>}
              <a className="btn sm" href={png} download={`${spec.headline.replace(/[^\w -]+/g, '') || 'flier'}.png`}><Icon name="download" size={14} /> Download PNG</a>
              <button className="btn sm" onClick={() => save(false)}>Save to Media</button>
              <button className="btn btn-primary sm" onClick={() => save(true)}><Icon name="plus" size={14} /> Add to service</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ThemeTool({ r }: { r: Runner }) {
  const lib = useLib();
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState<Theme | null>(null);
  const go = async () => {
    const out = await r.run((b) => runJSON<ThemeResult>({ ...b, system: r.sys(themeTask), prompt: q, schema: themeSchema, effort: 'low' }));
    if (out) setTheme(themeFromResult(out));
  };
  const sample = { id: 'ai-sample', kind: 'text' as const, text: 'Great is Thy faithfulness\nMorning by morning new mercies I see' };
  const sampleRef = { id: 'ai-sample-ref', kind: 'scripture' as const, text: 'The Lord is my shepherd; I shall not want.', reference: `Psalm 23:1 ${lib.settings.bibleVersion}` };
  return (
    <>
      <Prompt
        value={q}
        onChange={setQ}
        onGo={go}
        busy={r.busy}
        label="Design theme"
        rows={2}
        placeholder="Describe the look, e.g. calm Advent theme in deep purple with gentle gold light, elegant serif text"
        examples={['Easter sunrise, hopeful and bright', 'Bold youth night, neon on black', 'Simple readable scripture theme for older eyes']}
      />
      <Status r={r} />
      {theme && (
        <div className="ai-result">
          <div className="ai-theme-previews">
            <SlideView slide={sample} theme={theme} />
            <SlideView slide={sampleRef} theme={theme} />
          </div>
          <div className="row-gap">
            <input value={theme.name} onChange={(e) => setTheme({ ...theme, name: e.target.value })} />
            <button
              className="btn btn-primary"
              onClick={() => {
                update((d) => void d.themes.unshift({ ...theme, id: uid('th_') }));
                toast(`Saved "${theme.name}" to the Themes tab`);
              }}
            >
              <Icon name="plus" /> Save theme
            </button>
            <span className="muted small">Fine-tune it any time in the Themes tab.</span>
          </div>
        </div>
      )}
    </>
  );
}

function AskTool({ r }: { r: Runner }) {
  const [q, setQ] = useState('');
  const [log, setLog] = useState<{ q: string; a: string }[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const go = async () => {
    const question = q;
    const history = log.slice(-6).map((x) => `Earlier question: ${x.q}\nYour answer: ${x.a}`).join('\n\n');
    const out = await r.run((b) => runText({ ...b, system: r.sys(askTask), prompt: history ? `${history}\n\nNew question: ${question}` : question }));
    if (out) {
      setLog((l) => [...l, { q: question, a: out }]);
      setQ('');
      setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };
  return (
    <>
      <div className="ai-chat">
        {log.length === 0 && <div className="empty">Ask for worship set ideas, a welcome script, an offertory prayer, announcement wording, a devotional, or help using the app.</div>}
        {log.map((x, i) => (
          <div key={i}>
            <div className="ai-q">{x.q}</div>
            <div className="ai-a">
              {x.a}
              <button className="icon-btn sm" title="Copy" onClick={() => navigator.clipboard.writeText(x.a).then(() => toast('Copied'))}><Icon name="copy" size={14} /></button>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <Status r={r} />
      <Prompt value={q} onChange={setQ} onGo={go} busy={r.busy} label="Ask" rows={2} placeholder="Ask anything…" examples={['Suggest 5 songs for a communion Sunday', 'Write a 1-minute welcome for visitors']} />
    </>
  );
}
