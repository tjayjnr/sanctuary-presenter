import { useEffect, useRef, useState } from 'react';
import type { ServiceItem, Slide } from '../types';
import { update, useLib } from '../lib/store';
import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { useCtl } from './ControlApp';
import { itemTheme, itemTitle, useItemSlides } from './itemSlides';
import { SongEditor } from './SongsPanel';
import { uid } from '../lib/util';

/** Colour and short badge for a slide's section, so verses, choruses and bridges are easy to spot. */
export function sectionStyle(s: Slide): { color: string; badge: string } {
  if (s.kind === 'scripture') return { color: 'var(--sec-scripture)', badge: '' };
  if (s.kind === 'media') return { color: 'var(--sec-media)', badge: '' };
  if (s.kind === 'countdown') return { color: 'var(--sec-tag)', badge: '' };
  const l = (s.label ?? '').toLowerCase();
  const num = l.match(/\d+/)?.[0] ?? '';
  if (l.startsWith('pre')) return { color: 'var(--sec-pre)', badge: 'PC' };
  if (l.startsWith('chorus') || l.startsWith('refrain')) return { color: 'var(--sec-chorus)', badge: 'C' + num };
  if (l.startsWith('bridge')) return { color: 'var(--sec-bridge)', badge: 'B' + num };
  if (l.startsWith('verse')) return { color: 'var(--sec-verse)', badge: 'V' + num };
  if (l.startsWith('tag') || l.startsWith('ending') || l.startsWith('outro') || l.startsWith('coda')) return { color: 'var(--sec-tag)', badge: l[0].toUpperCase() };
  return { color: 'var(--sec-other)', badge: '' };
}

const ICON: Record<ServiceItem['type'], string> = { song: 'music', scripture: 'book', media: 'image', countdown: 'clock', slides: 'layers', giving: 'gift', trivia: 'help', camera: 'video', deck: 'template', header: 'text' };

export function SlideGrid() {
  const lib = useLib();
  const ctl = useCtl();
  const [size, setSize] = useState(230);
  const sel = ctl.selected;
  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  const scroller = useRef<HTMLDivElement>(null);

  // In the service, show every item's slides in one continuous run and scroll to the selected one.
  useEffect(() => {
    if (!sel?.inService) return;
    scroller.current?.querySelector(`[data-item="${sel.item.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [sel]);

  const showService = !sel || sel.inService;
  const libItem = !showService && sel && sel.item.type !== 'header' ? sel.item : null;

  return (
    <div className="slidegrid-wrap">
      <div className="center-head">
        <Icon name={showService ? 'list' : ICON[libItem?.type ?? 'song']} size={18} />
        <h2 className="center-title">{showService ? svc?.name ?? 'Service' : libItem ? itemTitle(libItem, lib) : ''}</h2>
        {showService && svc && <span className="muted small">{svc.items.filter((i) => i.type !== 'header').length} items</span>}
        <span className="grow" />
        <Icon name="image" size={14} />
        <input type="range" min={150} max={420} value={size} onChange={(e) => setSize(Number(e.target.value))} title="Slide size" className="size-slider" />
      </div>
      <div className="slidegrid-scroll" ref={scroller}>
        {showService && svc && svc.items.length === 0 && <Welcome />}
        {showService &&
          svc?.items.map((it) =>
            it.type === 'header' ? (
              <div key={it.id} className="group-band" data-item={it.id}>
                {it.title}
              </div>
            ) : (
              <ItemBlock key={it.id} item={it} inService size={size} />
            ),
          )}
        {libItem && <ItemBlock item={libItem} inService={false} size={size} />}
      </div>
    </div>
  );
}

function ItemBlock({ item, inService, size }: { item: ServiceItem; inService: boolean; size: number }) {
  const lib = useLib();
  const ctl = useCtl();
  const slides = useItemSlides(item, lib);
  const [editSong, setEditSong] = useState(false);
  const theme = itemTheme(item, lib);
  const song = item.type === 'song' ? lib.songs.find((s) => s.id === item.songId) : undefined;
  const isLiveItem = ctl.live?.item.id === item.id;
  const isPreviewItem = ctl.preview?.item.id === item.id;
  const selected = ctl.selected?.item.id === item.id;
  const click = (i: number) => {
    ctl.select(item, inService);
    return lib.settings.clickGoesLive ? ctl.toLive(item, i, inService) : ctl.toPreview(item, i, inService);
  };

  return (
    <section className={`item-block ${selected ? 'selected' : ''}`} data-item={item.id}>
      <div className="item-head" onClick={() => ctl.select(item, inService)}>
        <Icon name={ICON[item.type]} size={15} />
        <span className="item-title">{itemTitle(item, lib)}</span>
        {isLiveItem && <span className="pill live">LIVE</span>}
        <span className="muted small">
          {slides.length} slide{slides.length === 1 ? '' : 's'} · {theme.name}
        </span>
        <span className="grow" />
        {song && (
          <button className="icon-btn sm" title="Edit lyrics" onClick={(e) => (e.stopPropagation(), setEditSong(true))}>
            <Icon name="edit" size={14} />
          </button>
        )}
        {!inService && (
          <button
            className="btn xs"
            onClick={(e) => {
              e.stopPropagation();
              const copy = { ...item, id: uid('it_') };
              if (copy.type === 'scripture' && copy.ref.verseEnd >= 999 && ctl.preview?.item.id === item.id) {
                const per = lib.settings.versesPerSlide;
                const v = ctl.preview.index * per + 1;
                copy.ref = { ...copy.ref, verseStart: v, verseEnd: v + per - 1 };
              }
              ctl.addToService(copy);
            }}
          >
            <Icon name="plus" size={13} /> Add to show
          </button>
        )}
        <button className="btn xs btn-live" onClick={(e) => (e.stopPropagation(), ctl.toLive(item, 0, inService))}>
          <Icon name="play" size={12} /> Live
        </button>
      </div>
      <div className="slidegrid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` }}>
        {slides.length === 0 && <div className="empty">No slides.</div>}
        {slides.map((s, i) => {
          const live = isLiveItem && ctl.live!.index === i;
          const prev = isPreviewItem && ctl.preview!.index === i;
          const sec = sectionStyle(s);
          return (
            <div key={s.id} className={`thumb ${live ? 'live' : ''} ${prev ? 'preview' : ''}`} onClick={() => click(i)} onDoubleClick={() => ctl.toLive(item, i, inService)}>
              <SlideView slide={s} theme={theme} still timer={ctl.timer} branding={ctl.branding} redLetter={lib.settings.redLetter} />
              {sec.badge && (
                <span className="sec-badge" style={{ background: sec.color }}>
                  {sec.badge}
                </span>
              )}
              <div className="thumb-label" style={{ background: sec.color }}>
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
    </section>
  );
}

function Welcome() {
  return (
    <div className="welcome">
      <div className="welcome-mark">✦</div>
      <h2>Ready for service</h2>
      <p className="muted">Add songs, scriptures, media or text slides to this show. Their slides appear here in order.</p>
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

export function setItemTheme(itemId: string, themeId: string) {
  update((d) => {
    const s = d.services.find((x) => x.id === d.currentServiceId);
    const it = s?.items.find((x) => x.id === itemId);
    if (it && it.type !== 'header' && it.type !== 'media') (it as { themeId?: string }).themeId = themeId;
  });
}
