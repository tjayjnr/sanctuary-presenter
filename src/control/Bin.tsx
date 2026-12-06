import { useState } from 'react';
import type { MediaItem, ServiceItem, Theme } from '../types';
import { update, useLib } from '../lib/store';
import { allThemes } from '../lib/themes';
import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { useCtl } from './ControlApp';
import { setItemTheme } from './SlideGrid';
import { itemTheme, itemTitle } from './itemSlides';
import { DEFAULT_SIZES, startDrag } from './layout';

const SAMPLE = { id: 'bin-sample', kind: 'text' as const, text: 'Amazing grace' };

/** Bottom strip: quick access to themes/backgrounds and media while running the service. */
export function Bin({ height, onResize }: { height: number; onResize: (v: number) => void }) {
  const lib = useLib();
  const ctl = useCtl();
  const [tab, setTab] = useState<'themes' | 'media' | null>('themes');
  const [filter, setFilter] = useState<'all' | 'motion' | 'lyrics' | 'scripture'>('all');
  const sel = ctl.selected;
  const themable = sel && sel.inService && sel.item.type !== 'header' && sel.item.type !== 'media' ? sel.item : null;
  const current = themable ? itemTheme(themable, lib).id : lib.settings.songThemeId;

  const themes = allThemes(lib.themes).filter((t) =>
    filter === 'all' ? true : filter === 'motion' ? t.bg.type === 'motion' || t.bg.type === 'video' : t.category === filter || t.category === 'any',
  );

  const applyTheme = (t: Theme) => {
    if (themable) {
      setItemTheme(themable.id, t.id);
      toast(`"${itemTitle(themable, lib)}" now uses ${t.name}`);
    } else {
      update((d) => {
        if (t.category === 'scripture') d.settings.scriptureThemeId = t.id;
        else d.settings.songThemeId = t.id;
      });
      toast(`${t.name} is now the default ${t.category === 'scripture' ? 'scripture' : 'song'} theme`);
    }
  };

  const media = lib.media.filter((m) => m.kind !== 'audio' && !m.deck);
  const mediaItem = (m: MediaItem): ServiceItem => ({ id: `lib-${m.id}`, type: 'media', mediaId: m.id });

  return (
    <div className={`bin ${tab ? 'open' : ''}`} style={{ ['--bin-h' as string]: `${height}px` }}>
      {tab && (
        <div
          className="splitter y"
          title="Drag to resize (double-click to reset)"
          onPointerDown={(e) => startDrag(e, 'y', height, -1, onResize)}
          onDoubleClick={() => onResize(DEFAULT_SIZES.bin)}
        />
      )}
      <div className="bin-head">
        <button className={`bin-tab ${tab === 'themes' ? 'active' : ''}`} onClick={() => setTab(tab === 'themes' ? null : 'themes')}>
          <Icon name="palette" size={14} /> Backgrounds
        </button>
        <button className={`bin-tab ${tab === 'media' ? 'active' : ''}`} onClick={() => setTab(tab === 'media' ? null : 'media')}>
          <Icon name="image" size={14} /> Media
        </button>
        {tab === 'themes' && (
          <div className="seg">
            {(['all', 'motion', 'lyrics', 'scripture'] as const).map((f) => (
              <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : f === 'motion' ? 'Motion' : f === 'lyrics' ? 'Lyrics' : 'Scripture'}
              </button>
            ))}
          </div>
        )}
        <span className="grow" />
        {tab === 'themes' && <span className="muted small">{themable ? `Click to change "${itemTitle(themable, lib)}"` : 'Click to set the default theme'}</span>}
        <button className="icon-btn sm" onClick={() => setTab(tab ? null : 'themes')} title={tab ? 'Hide' : 'Show'}>
          <Icon name={tab ? 'down' : 'up'} size={14} />
        </button>
      </div>
      {tab === 'themes' && (
        <div className="bin-strip">
          {themes.map((t) => (
            <button key={t.id} className={`bin-card ${current === t.id ? 'active' : ''}`} onClick={() => applyTheme(t)} title={t.name}>
              <SlideView slide={SAMPLE} theme={t} still />
              <span>{t.name.replace(' (motion)', '')}</span>
              {t.bg.type === 'motion' && <span className="bin-motion">MOTION</span>}
            </button>
          ))}
        </div>
      )}
      {tab === 'media' && (
        <div className="bin-strip">
          {media.length === 0 && <div className="empty">Import pictures and videos in the Media tab.</div>}
          {media.map((m) => (
            <button
              key={m.id}
              className="bin-card"
              title={`${m.name}: click to preview, double-click to go live`}
              onClick={() => (ctl.select(mediaItem(m), false), ctl.toPreview(mediaItem(m), 0, false))}
              onDoubleClick={() => ctl.toLive(mediaItem(m), 0, false)}
            >
              <div className="bin-media">{m.kind === 'video' ? <video src={m.url} muted preload="metadata" /> : <img src={m.url} alt="" />}</div>
              <span>{m.name}</span>
              {m.kind === 'video' && <span className="bin-motion">VIDEO</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
