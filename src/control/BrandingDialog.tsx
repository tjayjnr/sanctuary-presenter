import { useMemo, useRef } from 'react';
import type { Branding, MediaItem } from '../types';
import { update, useLib } from '../lib/store';
import { defaultBranding } from '../lib/seed';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { SlideView } from '../components/SlideView';
import { toast } from '../components/Toast';
import { resolveTheme } from '../lib/themes';
import { putFile } from '../lib/webmedia';
import { uid } from '../lib/util';

/** Branding with the logo's picture address filled in, or null when there is nothing to show. */
export function useBranding(): Branding | null {
  const lib = useLib();
  const b = lib.settings.branding;
  const media = lib.media;
  return useMemo(() => {
    if (!b) return null;
    const url = media.find((m) => m.id === b.logoMediaId)?.url;
    if (!url && !b.churchName.trim()) return null;
    return { ...b, logoUrl: url };
  }, [b, media]);
}

const setB = (p: Partial<Branding>) => update((d) => void (d.settings.branding = { ...(d.settings.branding ?? defaultBranding()), ...p }));

export function BrandingDialog({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const b = lib.settings.branding ?? defaultBranding();
  const resolved = useBranding();
  const fileRef = useRef<HTMLInputElement>(null);
  const pictures = lib.media.filter((m) => m.kind === 'image');
  const theme = resolveTheme(lib.settings.songThemeId, lib.themes, lib.settings.songThemeId);

  const addPictures = (items: MediaItem[]) => {
    const pics = items.filter((m) => m.kind === 'image');
    if (!pics.length) return;
    update((d) => void d.media.push(...pics));
    setB({ logoMediaId: pics[0].id });
    toast('Logo added');
  };

  return (
    <Modal title="Church logo" wide onClose={onClose}>
      <div className="branding-layout">
        <div className="branding-form">
          <h3>Logo picture</h3>
          <div className="logo-pick">
            {pictures.map((m) => (
              <button key={m.id} className={`logo-option ${b.logoMediaId === m.id ? 'active' : ''}`} onClick={() => setB({ logoMediaId: m.id })} title={m.name}>
                <img src={m.url} alt={m.name} />
              </button>
            ))}
            <button
              className="logo-option add"
              onClick={async () => {
                if (window.sp) {
                  const got = await window.sp.importMedia();
                  addPictures(got.map((g) => ({ ...g, id: uid('med_') })));
                } else fileRef.current?.click();
              }}
              title="Import a logo picture (PNG with a transparent background looks best)"
            >
              <Icon name="upload" size={20} />
              <span>Import</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const id = uid('med_');
                await putFile(id, f).catch(() => toast('Could not store the picture in the browser', 'error'));
                addPictures([{ id, name: f.name.replace(/\.[^.]+$/, ''), kind: 'image', url: URL.createObjectURL(f) }]);
              }}
            />
          </div>
          {b.logoMediaId && (
            <button className="btn xs" onClick={() => setB({ logoMediaId: '' })}>
              Remove logo
            </button>
          )}
          <label className="field">
            <span>Church name (shown beside the logo in the bar style)</span>
            <input value={b.churchName} onChange={(e) => setB({ churchName: e.target.value })} placeholder="Grace Community Church" />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Style</span>
              <select value={b.style} onChange={(e) => setB({ style: e.target.value as Branding['style'] })}>
                <option value="logo">Logo only</option>
                <option value="bar">Lower-third bar with name</option>
              </select>
            </label>
            <label className="field">
              <span>Position</span>
              <select value={b.position} onChange={(e) => setB({ position: e.target.value as Branding['position'] })}>
                <option value="left">Bottom left</option>
                <option value="center">Bottom centre</option>
                <option value="right">Bottom right</option>
              </select>
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span>Size</span>
              <input type="range" min={50} max={240} value={b.size} onChange={(e) => setB({ size: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Opacity</span>
              <input type="range" min={0.2} max={1} step={0.05} value={b.opacity} onChange={(e) => setB({ opacity: Number(e.target.value) })} />
            </label>
          </div>
          <h3>Show it on</h3>
          <div className="check-grid">
            {(
              [
                ['onSlides', 'Announcements and text slides'],
                ['onSongs', 'Song lyrics'],
                ['onScripture', 'Scripture'],
                ['onGiving', 'Giving slide'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={b[k]} onChange={(e) => setB({ [k]: e.target.checked })} />
                {label}
              </label>
            ))}
          </div>
          <p className="muted small">
            Any single item can override this in its Edit box (Logo: on / off). The Logo button in the toolbar hides or shows it on screen instantly.
          </p>
        </div>
        <div className="branding-preview">
          <SlideView slide={{ id: 'demo', kind: 'text', text: 'Your lyrics or announcement\nappear like this', logo: true }} theme={theme} branding={resolved} still />
          {!resolved && <p className="muted small">Pick a logo or type the church name to see it here.</p>}
        </div>
      </div>
    </Modal>
  );
}
