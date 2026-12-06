import { useEffect, useRef, useState } from 'react';
import type { MediaItem, ServiceItem } from '../types';
import { update, useLib } from '../lib/store';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { useCtl } from './ControlApp';
import { uid } from '../lib/util';
import { resolveTheme } from '../lib/themes';
import { putFile } from '../lib/webmedia';

// One shared audio player so music keeps playing when you switch tabs.
const player = new Audio();
let playingId: string | null = null;
const playerListeners = new Set<() => void>();
player.addEventListener('ended', () => {
  playingId = null;
  playerListeners.forEach((l) => l());
});

function usePlayer() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    playerListeners.add(l);
    return () => void playerListeners.delete(l);
  }, []);
  return {
    playingId,
    toggle(m: MediaItem) {
      if (playingId === m.id) {
        player.pause();
        playingId = null;
      } else {
        player.src = m.url;
        player.play().catch(() => toast('Could not play that file', 'error'));
        playingId = m.id;
      }
      playerListeners.forEach((l) => l());
    },
  };
}

export function MediaPanel() {
  const lib = useLib();
  const ctl = useCtl();
  const fileRef = useRef<HTMLInputElement>(null);
  const audio = usePlayer();

  const add = (items: (Omit<MediaItem, 'id'> & { id?: string })[]) => {
    if (!items.length) return;
    update((d) => void d.media.push(...items.map((m) => ({ ...m, id: m.id ?? uid('med_') }))));
    toast(`Added ${items.length} file${items.length > 1 ? 's' : ''}`);
  };

  const asItem = (m: MediaItem): ServiceItem => ({ id: `lib-${m.id}`, type: 'media', mediaId: m.id });

  const makeTheme = (m: MediaItem) => {
    const base = resolveTheme(lib.settings.songThemeId, lib.themes, lib.settings.songThemeId);
    const id = uid('th_');
    update((d) => {
      d.themes.unshift({ ...structuredClone(base), id, builtIn: false, name: `${m.name} background`, bg: { ...base.bg, type: m.kind === 'video' ? 'video' : 'image', url: m.url, overlay: 0.35 } });
    });
    toast(`Created theme "${m.name} background" in the Themes tab`);
  };

  const visual = lib.media.filter((m) => m.kind !== 'audio');
  const sounds = lib.media.filter((m) => m.kind === 'audio');

  return (
    <div className="panel">
      <div className="list">
        {lib.media.length === 0 && <div className="empty">Import pictures, fliers, videos or music to show or play during the service.</div>}
        {visual.length > 0 && (
          <div className="media-grid">
            {visual.map((m) => (
              <div
                key={m.id}
                className={`media-card ${ctl.selected?.item.type === 'media' && ctl.selected.item.mediaId === m.id ? 'selected' : ''}`}
                onClick={() => {
                  ctl.select(asItem(m), false);
                  if (lib.settings.clickGoesLive) ctl.toLive(asItem(m), 0, false);
                  else ctl.toPreview(asItem(m), 0, false);
                }}
                onDoubleClick={() => ctl.toLive(asItem(m), 0, false)}
              >
                <div className="media-thumb">
                  {m.kind === 'image' ? <img src={m.url} alt="" loading="lazy" /> : <video src={m.url} muted preload="metadata" />}
                  {m.kind === 'video' && (
                    <span className="media-badge">
                      <Icon name="video" size={12} />
                    </span>
                  )}
                </div>
                <div className="media-name" title={m.name}>
                  {m.name}
                </div>
                <div className="media-actions">
                  <button className="icon-btn sm" title="Add to service" onClick={(e) => (e.stopPropagation(), ctl.addToService({ id: uid('it_'), type: 'media', mediaId: m.id }))}>
                    <Icon name="plus" size={14} />
                  </button>
                  <button className="icon-btn sm" title="Make a theme with this as the background" onClick={(e) => (e.stopPropagation(), makeTheme(m))}>
                    <Icon name="palette" size={14} />
                  </button>
                  <button className="icon-btn sm danger" title="Remove" onClick={(e) => (e.stopPropagation(), update((d) => void (d.media = d.media.filter((x) => x.id !== m.id))))}>
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {sounds.length > 0 && (
          <>
            <div className="group-label">Music & audio (plays from this computer)</div>
            {sounds.map((m) => (
              <div key={m.id} className="row">
                <button className={`icon-btn ${audio.playingId === m.id ? 'active' : ''}`} onClick={() => audio.toggle(m)} title={audio.playingId === m.id ? 'Pause' : 'Play'}>
                  <Icon name={audio.playingId === m.id ? 'pause' : 'play'} />
                </button>
                <span className="row-title">{m.name}</span>
                <span className="row-actions">
                  <button className="icon-btn sm danger" title="Remove" onClick={() => update((d) => void (d.media = d.media.filter((x) => x.id !== m.id)))}>
                    <Icon name="trash" size={14} />
                  </button>
                </span>
              </div>
            ))}
          </>
        )}
      </div>
      <div className="panel-foot">
        <button
          className="btn btn-primary sm"
          onClick={async () => {
            if (window.sp) add(await window.sp.importMedia());
            else fileRef.current?.click();
          }}
        >
          <Icon name="upload" /> Import media
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*,audio/*"
          multiple
          hidden
          onChange={async (e) => {
            // Web version: files are kept in the browser's storage so they survive a reload.
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            const items = [];
            for (const f of files) {
              const id = uid('med_');
              await putFile(id, f).catch(() => toast(`Could not store ${f.name} in the browser`, 'error'));
              items.push({
                id,
                name: f.name.replace(/\.[^.]+$/, ''),
                kind: (f.type.startsWith('video') ? 'video' : f.type.startsWith('audio') ? 'audio' : 'image') as MediaItem['kind'],
                url: URL.createObjectURL(f),
              });
            }
            add(items);
          }}
        />
      </div>
    </div>
  );
}
