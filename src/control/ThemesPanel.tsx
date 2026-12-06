import { useState } from 'react';
import type { Slide, Theme } from '../types';
import { update, useLib } from '../lib/store';
import { allThemes, FONTS } from '../lib/themes';
import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { uid } from '../lib/util';

const SAMPLE_LYRIC: Slide = { id: 's1', kind: 'text', text: 'Amazing grace! How sweet the sound\nThat saved a wretch like me!' };
const SAMPLE_VERSE: Slide = {
  id: 's2',
  kind: 'scripture',
  text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
  reference: 'John 3:16 KJV',
};

export function ThemesPanel() {
  const lib = useLib();
  const [editing, setEditing] = useState<Theme | null>(null);
  const themes = allThemes(lib.themes);

  const duplicate = (t: Theme) => setEditing({ ...structuredClone(t), id: uid('th_'), name: `${t.name} copy`, builtIn: false });

  return (
    <div className="panel">
      <div className="list">
        <div className="theme-grid">
          {themes.map((t) => {
            const isSong = lib.settings.songThemeId === t.id;
            const isScr = lib.settings.scriptureThemeId === t.id;
            return (
              <div key={t.id} className="theme-card">
                <div className="theme-thumb" onClick={() => (t.builtIn ? duplicate(t) : setEditing(t))} title={t.builtIn ? 'Click to customise a copy' : 'Edit theme'}>
                  <SlideView slide={t.category === 'scripture' ? SAMPLE_VERSE : SAMPLE_LYRIC} theme={t} still />
                </div>
                <div className="theme-meta">
                  <div className="theme-name">{t.name}</div>
                  <div className="theme-badges">
                    {isSong && <span className="pill">Songs</span>}
                    {isScr && <span className="pill gold">Scripture</span>}
                  </div>
                </div>
                <div className="theme-actions">
                  <button className={`btn xs ${isSong ? 'on' : ''}`} onClick={() => update((d) => void (d.settings.songThemeId = t.id))}>
                    Use for songs
                  </button>
                  <button className={`btn xs ${isScr ? 'on' : ''}`} onClick={() => update((d) => void (d.settings.scriptureThemeId = t.id))}>
                    Use for scripture
                  </button>
                  <button className="icon-btn sm" title="Duplicate and customise" onClick={() => duplicate(t)}>
                    <Icon name="copy" size={14} />
                  </button>
                  {!t.builtIn && (
                    <button className="icon-btn sm" title="Edit" onClick={() => setEditing(t)}>
                      <Icon name="edit" size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="panel-foot">
        <button className="btn btn-primary sm" onClick={() => duplicate(themes.find((x) => x.id === 'th_midnight')!)}>
          <Icon name="plus" /> New theme
        </button>
        <label className="toggle small">
          <input type="checkbox" checked={lib.settings.showSongFooter} onChange={(e) => update((d) => void (d.settings.showSongFooter = e.target.checked))} />
          <span>Show song credits / CCLI</span>
        </label>
      </div>
      {editing && <ThemeEditor theme={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ThemeEditor({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const lib = useLib();
  const [t, setT] = useState<Theme>(theme);
  const [sample, setSample] = useState<'lyric' | 'verse'>(theme.category === 'scripture' ? 'verse' : 'lyric');
  const isNew = !lib.themes.some((x) => x.id === theme.id);
  const set = (p: Partial<Theme>) => setT((x) => ({ ...x, ...p }));
  const font = (p: Partial<Theme['font']>) => setT((x) => ({ ...x, font: { ...x.font, ...p } }));
  const bg = (p: Partial<Theme['bg']>) => setT((x) => ({ ...x, bg: { ...x.bg, ...p } }));
  const box = (p: Partial<Theme['box']>) => setT((x) => ({ ...x, box: { ...x.box, ...p } }));
  const ref = (p: Partial<Theme['ref']>) => setT((x) => ({ ...x, ref: { ...x.ref, ...p } }));
  const visualMedia = lib.media.filter((m) => m.kind !== 'audio');

  const save = () => {
    update((d) => {
      const i = d.themes.findIndex((x) => x.id === t.id);
      if (i >= 0) d.themes[i] = t;
      else d.themes.unshift(t);
    });
    onClose();
  };

  return (
    <Modal
      title={isNew ? 'New theme' : `Edit theme: ${theme.name}`}
      wide
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button
              className="btn danger"
              onClick={() => {
                update((d) => {
                  d.themes = d.themes.filter((x) => x.id !== t.id);
                  if (d.settings.songThemeId === t.id) d.settings.songThemeId = 'th_glory';
                  if (d.settings.scriptureThemeId === t.id) d.settings.scriptureThemeId = 'th_scripture_gold';
                });
                onClose();
              }}
            >
              Delete theme
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save theme
          </button>
        </>
      }
    >
      <div className="theme-editor">
        <div className="theme-form">
          <label className="field">
            <span>Name</span>
            <input value={t.name} onChange={(e) => set({ name: e.target.value })} />
          </label>

          <h3>Background</h3>
          <div className="seg small">
            {(['color', 'gradient', 'motion', 'image', 'video'] as const).map((k) => (
              <button key={k} className={t.bg.type === k ? 'active' : ''} onClick={() => bg({ type: k })}>
                {k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
          {t.bg.type === 'color' && <Color label="Colour" value={t.bg.color} onChange={(v) => bg({ color: v })} />}
          {(t.bg.type === 'gradient' || t.bg.type === 'motion') && (
            <div className="grid3">
              {[0, 1, 2].map((i) => (
                <Color
                  key={i}
                  label={`Colour ${i + 1}`}
                  value={t.bg.colors[i] ?? '#000000'}
                  onChange={(v) => {
                    const c = [...t.bg.colors];
                    c[i] = v;
                    bg({ colors: c });
                  }}
                />
              ))}
            </div>
          )}
          {t.bg.type === 'gradient' && <Range label="Angle" min={0} max={360} value={t.bg.angle} onChange={(v) => bg({ angle: v })} />}
          {t.bg.type === 'motion' && (
            <label className="field">
              <span>Motion style</span>
              <select value={t.bg.motion ?? 'aurora'} onChange={(e) => bg({ motion: e.target.value as Theme['bg']['motion'] })}>
                <option value="aurora">Aurora glow</option>
                <option value="waves">Flowing waves</option>
                <option value="bokeh">Candlelight bokeh</option>
                <option value="stars">Starry sky</option>
                <option value="rays">Heaven rays</option>
                <option value="embers">Rising embers</option>
                <option value="flow">Colour flow</option>
                <option value="clouds">Soft clouds</option>
                <option value="ribbons">Silk ribbons</option>
                <option value="snow">Gentle snow</option>
                <option value="grid">Neon grid</option>
                <option value="leaks">Light leaks</option>
                <option value="cross">Glowing cross</option>
              </select>
            </label>
          )}
          {(t.bg.type === 'image' || t.bg.type === 'video') && (
            <>
              <label className="field">
                <span>{t.bg.type === 'image' ? 'Picture' : 'Video'} from your media library</span>
                <select value={t.bg.url ?? ''} onChange={(e) => bg({ url: e.target.value })}>
                  <option value="">Choose…</option>
                  {visualMedia
                    .filter((m) => m.kind === t.bg.type)
                    .map((m) => (
                      <option key={m.id} value={m.url}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </label>
              {!visualMedia.some((m) => m.kind === t.bg.type) && <div className="hint-line">Import pictures or videos in the Media tab first.</div>}
              <Range label="Blur" min={0} max={30} value={t.bg.blur} onChange={(v) => bg({ blur: v })} />
            </>
          )}
          <Range label="Darken background" min={0} max={90} value={Math.round(t.bg.overlay * 100)} onChange={(v) => bg({ overlay: v / 100 })} suffix="%" />

          <h3>Text</h3>
          <div className="grid2">
            <label className="field">
              <span>Font</span>
              <select value={t.font.family} onChange={(e) => font({ family: e.target.value })}>
                {FONTS.map((f) => (
                  <option key={f} value={f} style={{ fontFamily: f }}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Weight</span>
              <select value={t.font.weight} onChange={(e) => font({ weight: Number(e.target.value) })}>
                {[300, 400, 500, 600, 700, 800, 900].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid2">
            <Color label="Text colour" value={t.font.color} onChange={(v) => font({ color: v })} />
            <Range label="Max size" min={30} max={200} value={t.font.size} onChange={(v) => font({ size: v })} suffix="px" />
          </div>
          <div className="grid2">
            <Range label="Line spacing" min={90} max={200} value={Math.round(t.font.lineHeight * 100)} onChange={(v) => font({ lineHeight: v / 100 })} suffix="%" />
            <Range label="Margin" min={20} max={300} value={t.padding} onChange={(v) => set({ padding: v })} suffix="px" />
          </div>
          <div className="grid2">
            <label className="field">
              <span>Align</span>
              <div className="seg small">
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button key={a} className={t.align === a ? 'active' : ''} onClick={() => set({ align: a })}>
                    {a}
                  </button>
                ))}
              </div>
            </label>
            <label className="field">
              <span>Position</span>
              <div className="seg small">
                {(['top', 'middle', 'bottom'] as const).map((a) => (
                  <button key={a} className={t.valign === a ? 'active' : ''} onClick={() => set({ valign: a })}>
                    {a}
                  </button>
                ))}
              </div>
            </label>
          </div>
          <div className="checks">
            <label className="toggle">
              <input type="checkbox" checked={t.font.uppercase} onChange={(e) => font({ uppercase: e.target.checked })} /> <span>ALL CAPS</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={t.font.italic} onChange={(e) => font({ italic: e.target.checked })} /> <span>Italic</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={t.shadow} onChange={(e) => set({ shadow: e.target.checked })} /> <span>Shadow</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={t.outline > 0} onChange={(e) => set({ outline: e.target.checked ? 3 : 0 })} /> <span>Outline</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={t.layout === 'lowerThird'} onChange={(e) => set({ layout: e.target.checked ? 'lowerThird' : 'full' })} /> <span>Lower third</span>
            </label>
          </div>

          <h3>Text box</h3>
          <label className="toggle">
            <input type="checkbox" checked={t.box.enabled} onChange={(e) => box({ enabled: e.target.checked })} /> <span>Put text on a box</span>
          </label>
          {t.box.enabled && (
            <div className="grid3">
              <Color label="Box colour" value={t.box.color} onChange={(v) => box({ color: v })} />
              <Range label="Opacity" min={0} max={100} value={Math.round(t.box.opacity * 100)} onChange={(v) => box({ opacity: v / 100 })} suffix="%" />
              <Range label="Corners" min={0} max={60} value={t.box.radius} onChange={(v) => box({ radius: v })} />
            </div>
          )}

          <h3>Scripture reference</h3>
          <div className="grid3">
            <Color label="Colour" value={t.ref.color} onChange={(v) => ref({ color: v })} />
            <Range label="Size" min={16} max={100} value={t.ref.size} onChange={(v) => ref({ size: v })} />
            <label className="field">
              <span>Where</span>
              <select value={t.ref.position} onChange={(e) => ref({ position: e.target.value as Theme['ref']['position'] })}>
                <option value="below">Below text</option>
                <option value="top">Above text</option>
                <option value="corner">Bottom corner</option>
              </select>
            </label>
          </div>
        </div>
        <div className="theme-preview">
          <div className="seg small">
            <button className={sample === 'lyric' ? 'active' : ''} onClick={() => setSample('lyric')}>
              Lyrics
            </button>
            <button className={sample === 'verse' ? 'active' : ''} onClick={() => setSample('verse')}>
              Scripture
            </button>
          </div>
          <div className="theme-preview-frame">
            <SlideView slide={sample === 'lyric' ? SAMPLE_LYRIC : SAMPLE_VERSE} theme={t} />
          </div>
          <p className="muted small">Text shrinks automatically to fit long verses. Max size is used for short lines.</p>
        </div>
      </div>
    </Modal>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field color-field">
      <span>{label}</span>
      <div className="color-input">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </label>
  );
}

function Range({ label, value, min, max, onChange, suffix = '' }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <label className="field">
      <span>
        {label} <em className="hint">{value}{suffix}</em>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
