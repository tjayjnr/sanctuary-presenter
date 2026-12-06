import { useMemo, useRef, useState } from 'react';
import type { ServiceItem, Song } from '../types';
import { update, useLib } from '../lib/store';
import { UsageReport } from './UsageReport';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { SlideView } from '../components/SlideView';
import { toast } from '../components/Toast';
import { useCtl } from './ControlApp';
import { songSlides, parseSections } from '../lib/songs';
import { formatPastedLyrics, parseSongCollection, parseSongFile, songFromPaste } from '../lib/songImport';
import { allThemes, resolveTheme } from '../lib/themes';
import { uid } from '../lib/util';

export function SongsPanel() {
  const lib = useLib();
  const ctl = useCtl();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Song | null>(null);
  const [pasting, setPasting] = useState(false);
  const [report, setReport] = useState(false);
  const [coll, setColl] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const collections = useMemo(() => [...new Set(lib.songs.map((x) => x.collection ?? (x.ccli || x.copyright ? '' : '')).filter(Boolean))].sort() as string[], [lib.songs]);

  const songs = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = [...lib.songs].filter((x) => !coll || x.collection === coll).sort((a, b) => (coll && a.number && b.number ? Number(a.number) - Number(b.number) : a.title.localeCompare(b.title)));
    if (!s) return list;
    return list.filter((x) => x.number === s || x.title.toLowerCase().includes(s) || x.author.toLowerCase().includes(s) || x.text.toLowerCase().includes(s));
  }, [lib.songs, q, coll]);

  const asItem = (song: Song): ServiceItem => ({ id: `lib-${song.id}`, type: 'song', songId: song.id });

  const importFiles = async (files: { name: string; text: string }[]) => {
    const imported = files
      .flatMap((f) => (/\.(json|csv)$/i.test(f.name) ? parseSongCollection(f.name, f.text) : [parseSongFile(f.name, f.text)]))
      .filter((s): s is Song => !!s && !!s.text.trim());
    if (!imported.length) return toast('No lyrics found in those files', 'error');
    update((d) => void d.songs.push(...imported));
    toast(`Imported ${imported.length} song${imported.length > 1 ? 's' : ''}`);
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <div className="search grow">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, author or lyrics" />
        </div>
      </div>
      {collections.length > 0 && (
        <div className="panel-head" style={{ paddingTop: 0 }}>
          <select className="grow" value={coll} onChange={(e) => setColl(e.target.value)}>
            <option value="">All songs ({lib.songs.length})</option>
            {collections.map((c) => (
              <option key={c} value={c}>
                {c} ({lib.songs.filter((x) => x.collection === c).length})
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="list">
        {songs.length === 0 && <div className="empty">No songs found.</div>}
        {songs.map((s) => (
          <div
            key={s.id}
            className={`row ${ctl.selected?.item.type === 'song' && ctl.selected.item.songId === s.id ? 'selected' : ''}`}
            onClick={() => ctl.select(asItem(s), false)}
            onDoubleClick={() => ctl.toLive(asItem(s), 0, false)}
          >
            <Icon name="music" />
            <div className="row-title">
              <div>
                {s.number && coll && <span className="muted">{s.number}. </span>}
                {s.title}
              </div>
              {s.author && <div className="row-sub">{s.author}</div>}
            </div>
            <span className="row-actions">
              <button className="icon-btn sm" title="Add to service" onClick={(e) => (e.stopPropagation(), ctl.addToService({ id: uid('it_'), type: 'song', songId: s.id }))}>
                <Icon name="plus" size={14} />
              </button>
              <button className="icon-btn sm" title="Edit song" onClick={(e) => (e.stopPropagation(), setEditing(s))}>
                <Icon name="edit" size={14} />
              </button>
            </span>
          </div>
        ))}
      </div>
      <div className="panel-foot">
        <button
          className="btn btn-primary sm"
          onClick={() => setEditing({ id: uid('song_'), title: '', author: '', copyright: '', ccli: '', key: '', text: '[Verse 1]\n\n\n[Chorus]\n', arrangement: '', linesPerSlide: 4, updatedAt: Date.now() })}
        >
          <Icon name="plus" /> New song
        </button>
        <button
          className="btn sm"
          title="Import song files: CCLI SongSelect .txt, OpenLyrics .xml (OpenLP and others), OpenSong"
          onClick={async () => {
            if (window.sp) importFiles(await window.sp.openTextFiles({ title: 'Import lyric files', filters: [{ name: 'Song files (SongSelect .txt, OpenLyrics .xml, OpenSong, hymnal .json/.csv)', extensions: ['txt', 'xml', 'json', 'csv', '*'] }] }));
            else fileRef.current?.click();
          }}
        >
          <Icon name="upload" /> Import
        </button>
        <button className="btn sm" title="Paste lyrics from anywhere; verses and chorus are worked out for you" onClick={() => setPasting(true)}>
          <Icon name="copy" /> Paste
        </button>
        <button className="btn sm" title="Which songs were shown, for your CCLI copyright report" onClick={() => setReport(true)}>
          <Icon name="list" /> Usage report
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.xml,.json,.csv,text/plain,application/xml,application/json,text/csv"
          multiple
          hidden
          onChange={async (e) => {
            const files = await Promise.all([...(e.target.files ?? [])].map(async (f) => ({ name: f.name, text: await f.text() })));
            importFiles(files);
            e.target.value = '';
          }}
        />
      </div>
      {editing && <SongEditor song={editing} onClose={() => setEditing(null)} />}
      {report && <UsageReport onClose={() => setReport(false)} />}
      {pasting && <PasteSong collections={collections} onClose={() => setPasting(false)} onDone={(song) => (setPasting(false), setEditing(song))} />}
    </div>
  );
}

export function SongEditor({ song, onClose }: { song: Song; onClose: () => void }) {
  const lib = useLib();
  const ctl = useCtl();
  const [s, setS] = useState<Song>(song);
  const isNew = !lib.songs.some((x) => x.id === song.id);
  const set = (p: Partial<Song>) => setS((x) => ({ ...x, ...p }));
  const theme = resolveTheme(s.themeId, lib.themes, lib.settings.songThemeId);
  const slides = useMemo(() => songSlides(s, lib.settings.showSongFooter), [s, lib.settings.showSongFooter]);
  const labels = useMemo(() => parseSections(s.text, s.linesPerSlide).map((x) => x.label), [s.text, s.linesPerSlide]);

  const save = () => {
    if (!s.title.trim()) return toast('Please give the song a title', 'error');
    update((d) => {
      const i = d.songs.findIndex((x) => x.id === s.id);
      const v = { ...s, updatedAt: Date.now() };
      if (i >= 0) d.songs[i] = v;
      else d.songs.push(v);
    });
    toast('Song saved');
    onClose();
  };

  const insert = (label: string) => set({ text: s.text.replace(/\s*$/, '') + `\n\n[${label}]\n` });

  return (
    <Modal
      title={isNew ? 'New song' : `Edit: ${song.title}`}
      wide
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button
              className="btn danger"
              onClick={() => {
                if (!confirmDelete(s.title)) return;
                update((d) => {
                  d.songs = d.songs.filter((x) => x.id !== s.id);
                  d.services.forEach((sv) => (sv.items = sv.items.filter((it) => !(it.type === 'song' && it.songId === s.id))));
                });
                if (ctl.selected?.item.type === 'song' && ctl.selected.item.songId === s.id) ctl.select({ id: 'none', type: 'header', title: '' }, false);
                onClose();
              }}
            >
              Delete song
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save song
          </button>
        </>
      }
    >
      <div className="song-editor">
        <div className="song-form">
          <div className="grid2">
            <label className="field">
              <span>Title</span>
              <input value={s.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
            </label>
            <label className="field">
              <span>Author / artist</span>
              <input value={s.author} onChange={(e) => set({ author: e.target.value })} />
            </label>
            <label className="field">
              <span>Copyright</span>
              <input value={s.copyright} onChange={(e) => set({ copyright: e.target.value })} placeholder="e.g. 2019 Example Music" />
            </label>
            <label className="field">
              <span>CCLI song number</span>
              <input value={s.ccli} onChange={(e) => set({ ccli: e.target.value })} />
            </label>
          </div>
          <div className="field">
            <span>
              Lyrics <em className="hint">Start sections with [Verse 1], [Chorus], [Bridge]. A blank line starts a new slide.</em>
            </span>
            <div className="chips">
              {['Verse', 'Chorus', 'Pre-Chorus', 'Bridge', 'Tag', 'Ending'].map((l) => (
                <button key={l} className="chip" onClick={() => insert(l === 'Verse' ? `Verse ${labels.filter((x) => x.startsWith('Verse')).length + 1}` : l)}>
                  + {l}
                </button>
              ))}
            </div>
            <textarea className="lyrics" rows={18} value={s.text} onChange={(e) => set({ text: e.target.value })} spellCheck />
          </div>
          <div className="grid3">
            <label className="field">
              <span>Order (e.g. V1 C V2 C B C)</span>
              <input value={s.arrangement} onChange={(e) => set({ arrangement: e.target.value })} placeholder="Leave empty to use written order" />
            </label>
            <label className="field">
              <span>Max lines per slide</span>
              <input type="number" min={1} max={12} value={s.linesPerSlide} onChange={(e) => set({ linesPerSlide: Number(e.target.value) || 4 })} />
            </label>
            <label className="field">
              <span>Theme</span>
              <select value={s.themeId ?? ''} onChange={(e) => set({ themeId: e.target.value || undefined })}>
                <option value="">Default song theme</option>
                {allThemes(lib.themes).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="song-preview">
          <div className="muted small">{slides.length} slides</div>
          <div className="mini-grid">
            {slides.map((sl) => (
              <div key={sl.id} className="mini">
                <SlideView slide={sl} theme={theme} still />
                <div className="mini-label">{sl.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function confirmDelete(name: string) {
  // window.confirm is synchronous and safe in Electron's control window.
  return window.confirm(`Delete "${name}"? This removes it from every service plan.`);
}

function PasteSong({ collections, onClose, onDone }: { collections: string[]; onClose: () => void; onDone: (s: Song) => void }) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [collection, setCollection] = useState('');
  const [raw, setRaw] = useState('');
  const preview = raw.trim() ? formatPastedLyrics(raw) : '';
  return (
    <Modal
      title="Paste a song"
      wide
      onClose={onClose}
      footer={
        <>
          <span className="muted small grow">Next you can check the slides and fix anything before saving.</span>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!raw.trim()}
            onClick={() => onDone(songFromPaste(title || raw.trim().split('\n')[0].replace(/^\d+[.)]\s*/, '').slice(0, 60), raw, { author, collection: collection.trim() || undefined }))}
          >
            Continue
          </button>
        </>
      }
    >
      <div className="field-row">
        <label className="field">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Taken from the first line if empty" autoFocus />
        </label>
        <label className="field">
          <span>Artist or writer</span>
          <input value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label className="field">
          <span>Collection (optional)</span>
          <input value={collection} onChange={(e) => setCollection(e.target.value)} list="song-colls" placeholder="Ghana gospel, Yoruba hymns…" />
          <datalist id="song-colls">
            {collections.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
      </div>
      <div className="paste-grid">
        <label className="field">
          <span>Paste the lyrics (leave a blank line between verses)</span>
          <textarea rows={16} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={'Verse one lines…\n\nChorus lines…\n\nVerse two lines…\n\nChorus lines…'} />
        </label>
        <div className="field">
          <span>How it will be split</span>
          <pre className="paste-preview">{preview || 'Verses and the chorus appear here.'}</pre>
        </div>
      </div>
      <p className="muted small">Works in any language: English, Twi, Ga, Ewe, Yoruba, Igbo, Hausa, Pidgin and more. Only add songs your church has the right to project (for example with a CCLI licence).</p>
    </Modal>
  );
}
