import { useState } from 'react';
import { useLib } from '../lib/store';
import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { useCtl } from './ControlApp';
import { itemTheme, itemTitle, useItemSlides } from './itemSlides';
import { SongEditor } from './SongsPanel';
import { uid } from '../lib/util';

export function SlideGrid() {
  const lib = useLib();
  const ctl = useCtl();
  const sel = ctl.selected;
  const item = sel?.item.type === 'header' ? null : sel?.item ?? null;
  const slides = useItemSlides(item, lib);
  const [editSong, setEditSong] = useState(false);
  const [size, setSize] = useState(240);

  if (!item) return <Welcome />;
  const theme = itemTheme(item, lib);
  const song = item.type === 'song' ? lib.songs.find((s) => s.id === item.songId) : undefined;
  const isLiveItem = ctl.live?.item.id === item.id;
  const isPreviewItem = ctl.preview?.item.id === item.id;

  const click = (i: number) => (lib.settings.clickGoesLive ? ctl.toLive(item, i, sel!.inService) : ctl.toPreview(item, i, sel!.inService));

  return (
    <div className="slidegrid-wrap">
      <div className="center-head">
        <div>
          <h2 className="center-title">{itemTitle(item, lib)}</h2>
          <div className="muted small">
            {slides.length} slide{slides.length === 1 ? '' : 's'} · theme: {theme.name}
            {song?.author ? ` · ${song.author}` : ''}
          </div>
        </div>
        <span className="grow" />
        <input type="range" min={160} max={420} value={size} onChange={(e) => setSize(Number(e.target.value))} title="Thumbnail size" className="size-slider" />
        {song && (
          <button className="btn sm" onClick={() => setEditSong(true)}>
            <Icon name="edit" /> Edit lyrics
          </button>
        )}
        {!sel!.inService && (
          <button
            className="btn sm"
            onClick={() => {
              const copy = { ...item, id: uid('it_') };
              if (copy.type === 'scripture' && copy.ref.verseEnd >= 999 && ctl.preview?.item.id === item.id) {
                // Add the verse currently in preview rather than the whole chapter.
                const per = lib.settings.versesPerSlide;
                const v = ctl.preview.index * per + 1;
                copy.ref = { ...copy.ref, verseStart: v, verseEnd: v + per - 1 };
              }
              ctl.addToService(copy);
            }}
          >
            <Icon name="plus" /> Add to service
          </button>
        )}
        <button className="btn sm btn-live" onClick={() => ctl.toLive(item, 0, sel!.inService)}>
          <Icon name="play" /> Go live
        </button>
      </div>
      <div className="slidegrid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` }}>
        {slides.length === 0 && <div className="empty">This item has no slides yet.</div>}
        {slides.map((s, i) => {
          const live = isLiveItem && ctl.live!.index === i;
          const prev = isPreviewItem && ctl.preview!.index === i;
          return (
            <div key={s.id} className={`thumb ${live ? 'live' : ''} ${prev ? 'preview' : ''}`} onClick={() => click(i)} onDoubleClick={() => ctl.toLive(item, i, sel!.inService)}>
              <SlideView slide={s} theme={theme} still timer={ctl.timer} />
              <div className="thumb-label">
                <span className="thumb-num">{i + 1}</span>
                <span className="thumb-text">{s.label}</span>
                {live && <span className="pill live">LIVE</span>}
                {prev && !live && <span className="pill">PREVIEW</span>}
              </div>
            </div>
          );
        })}
      </div>
      {editSong && song && <SongEditor song={song} onClose={() => setEditSong(false)} />}
    </div>
  );
}

function Welcome() {
  return (
    <div className="welcome">
      <div className="welcome-mark">✦</div>
      <h2>Ready for service</h2>
      <p className="muted">Pick an item from the service, a song, a scripture or a picture. Its slides appear here.</p>
      <div className="shortcuts">
        {[
          ['Click', 'Send slide to preview'],
          ['Double-click', 'Send slide live'],
          ['Enter', 'Preview → Live'],
          ['→ / Space', 'Next slide'],
          ['←', 'Previous slide'],
          ['B', 'Black screen'],
          ['C', 'Clear text (keep background)'],
          ['Esc', 'Clear everything'],
          ['F1 / F2 / F3', 'Service / Songs / Bible'],
        ].map(([k, v]) => (
          <div key={k} className="shortcut">
            <kbd>{k}</kbd>
            <span>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
