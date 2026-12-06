import { useRef, useState } from 'react';
import { importPresentationDesktop, importPresentationFile, type ImportResult } from '../lib/presentImport';
import { toast } from '../components/Toast';
import type { ServiceItem } from '../types';
import { update, useLib } from '../lib/store';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useCtl } from './ControlApp';
import { itemTitle } from './itemSlides';
import { nextSunday, uid } from '../lib/util';
import { allThemes, resolveTheme } from '../lib/themes';
import { TEMPLATES } from '../lib/templates';
import { SlideView } from '../components/SlideView';
import { GivingFields } from './GivingFields';
import { TextStyleBar } from './TextStyleBar';
import { useBranding } from './BrandingDialog';

const ICON: Record<ServiceItem['type'], string> = {
  song: 'music',
  scripture: 'book',
  media: 'image',
  countdown: 'clock',
  slides: 'layers',
  giving: 'gift', trivia: 'help', camera: 'video', deck: 'template',
  header: 'text',
};

export function ServicePanel() {
  const lib = useLib();
  const ctl = useCtl();
  const svc = lib.services.find((s) => s.id === lib.currentServiceId)!;
  const [dragId, setDragId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [svcEdit, setSvcEdit] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [importing, setImporting] = useState('');
  const presRef = useRef<HTMLInputElement>(null);
  const runImport = async (fn: () => Promise<ImportResult | null>) => {
    setImporting('Importing…');
    try {
      const r = await fn();
      if (!r) return;
      if ('media' in r) {
        if (!r.media.length) return toast('No pages found in that file', 'error');
        update((d) => void d.media.push(...r.media));
        ctl.addToService({ id: uid('it_'), type: 'deck', title: r.title, mediaIds: r.media.map((m) => m.id) });
      } else {
        const body = r.texts.filter((t) => t.trim()).join('\n---\n');
        if (!body) return toast('No slide text found in that file', 'error');
        ctl.addToService({ id: uid('it_'), type: 'slides', title: r.title, body });
        toast('Imported the slide text. For the full slide pictures, install PowerPoint or LibreOffice, or save the file as PDF.');
      }
    } catch (e) {
      toast(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error');
    } finally {
      setImporting('');
    }
  };

  const mutate = (fn: (items: ServiceItem[]) => void) =>
    update((d) => {
      const s = d.services.find((x) => x.id === d.currentServiceId)!;
      fn(s.items);
    });

  const move = (id: string, to: number) =>
    mutate((items) => {
      const from = items.findIndex((x) => x.id === id);
      if (from < 0) return;
      const [it] = items.splice(from, 1);
      items.splice(Math.max(0, Math.min(to, items.length)), 0, it);
    });

  const sorted = [...lib.services].sort((a, b) => b.date.localeCompare(a.date));
  const liveId = ctl.live?.inService ? ctl.live.item.id : null;
  const previewId = ctl.preview?.inService ? ctl.preview.item.id : null;

  return (
    <div className="panel">
      <div className="panel-head">
        <select
          className="grow"
          value={svc.id}
          onChange={(e) => update((d) => void (d.currentServiceId = e.target.value))}
          aria-label="Service plan"
        >
          {sorted.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date} · {s.name}
            </option>
          ))}
        </select>
        <button className="icon-btn" title="Edit service name and date" onClick={() => setSvcEdit(true)}>
          <Icon name="edit" />
        </button>
        <button
          className="icon-btn"
          title="New service plan"
          onClick={() =>
            update((d) => {
              const id = uid('svc_');
              d.services.push({ id, name: 'Sunday Service', date: nextSunday(), items: [] });
              d.currentServiceId = id;
            })
          }
        >
          <Icon name="plus" />
        </button>
      </div>

      <div className="list" onDragOver={(e) => e.preventDefault()}>
        {svc.items.length === 0 && <div className="empty">This service is empty. Add songs from the Songs tab, scriptures from the Bible tab, or use the buttons below.</div>}
        {svc.items.map((it, i) => (
          <div
            key={it.id}
            className={`row svc-row ${it.type === 'header' ? 'header' : ''} ${ctl.selected?.item.id === it.id ? 'selected' : ''} ${liveId === it.id ? 'is-live' : ''} ${previewId === it.id ? 'is-preview' : ''}`}
            draggable
            onDragStart={() => setDragId(it.id)}
            onDragEnd={() => setDragId(null)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId && dragId !== it.id) move(dragId, i);
            }}
            onClick={() => it.type !== 'header' && ctl.select(it, true)}
            onDoubleClick={() => it.type !== 'header' && ctl.toLive(it, 0, true)}
          >
            <span className="grip">
              <Icon name="grip" size={14} />
            </span>
            <Icon name={ICON[it.type]} />
            <span className="row-title">{itemTitle(it, lib)}</span>
            {liveId === it.id && <span className="pill live">LIVE</span>}
            <span className="row-actions">
              <button className="icon-btn sm" title="Move up" onClick={(e) => (e.stopPropagation(), move(it.id, i - 1))}>
                <Icon name="up" size={14} />
              </button>
              <button className="icon-btn sm" title="Move down" onClick={(e) => (e.stopPropagation(), move(it.id, i + 1))}>
                <Icon name="down" size={14} />
              </button>
              <button className="icon-btn sm" title="Edit" onClick={(e) => (e.stopPropagation(), setEditing(it))}>
                <Icon name="edit" size={14} />
              </button>
              <button className="icon-btn sm danger" title="Remove from service" onClick={(e) => (e.stopPropagation(), mutate((items) => items.splice(i, 1)))}>
                <Icon name="trash" size={14} />
              </button>
            </span>
          </div>
        ))}
      </div>

      <div className="panel-foot wrap">
        <button className="btn sm" onClick={() => setEditing({ id: uid('it_'), type: 'header', title: 'New section' })}>
          <Icon name="text" /> Section
        </button>
        <button className="btn sm" onClick={() => setEditing({ id: uid('it_'), type: 'slides', title: 'Announcement', body: 'Title\nDetails here' })}>
          <Icon name="layers" /> Text slides
        </button>
        <button className="btn sm" onClick={() => setEditing({ id: uid('it_'), type: 'countdown', seconds: 300, label: 'Service begins in' })}>
          <Icon name="clock" /> Countdown
        </button>
        <button className="btn sm" onClick={() => setEditing({ id: uid('it_'), type: 'giving' })}>
          <Icon name="gift" /> Giving
        </button>
        <button className="btn sm" onClick={() => setTemplatesOpen(true)}>
          <Icon name="template" /> Templates
        </button>
        <button className="btn sm" disabled={!!importing} onClick={() => (window.spPresent ? runImport(() => importPresentationDesktop(setImporting)) : presRef.current?.click())} title="Import a PowerPoint or PDF; each slide becomes a picture">
          <Icon name="upload" /> {importing || 'PowerPoint / PDF'}
        </button>
        <input
          ref={presRef}
          type="file"
          hidden
          accept=".pdf,.pptx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) runImport(() => importPresentationFile(f, setImporting));
          }}
        />
      </div>
      {templatesOpen && (
        <TemplatePicker
          onClose={() => setTemplatesOpen(false)}
          onPick={(item) => {
            setTemplatesOpen(false);
            setEditing(item);
          }}
        />
      )}

      {editing && (
        <ItemEditor
          item={editing}
          isNew={!svc.items.some((x) => x.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(item, isNew) => {
            mutate((items) => {
              const idx = items.findIndex((x) => x.id === item.id);
              if (idx >= 0) items[idx] = item;
              else items.push(item);
            });
            if (!isNew && ctl.selected?.item.id === item.id) ctl.select(item, true);
            setEditing(null);
          }}
        />
      )}
      {svcEdit && <ServiceEditor onClose={() => setSvcEdit(false)} />}
    </div>
  );
}

function ServiceEditor({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const svc = lib.services.find((s) => s.id === lib.currentServiceId)!;
  const [name, setName] = useState(svc.name);
  const [date, setDate] = useState(svc.date);
  const save = () => {
    update((d) => {
      const s = d.services.find((x) => x.id === svc.id)!;
      s.name = name;
      s.date = date;
    });
    onClose();
  };
  return (
    <Modal
      title="Service plan"
      onClose={onClose}
      footer={
        <>
          <button
            className="btn danger"
            disabled={lib.services.length < 2}
            onClick={() => {
              update((d) => {
                d.services = d.services.filter((x) => x.id !== svc.id);
                d.currentServiceId = d.services[0].id;
              });
              onClose();
            }}
          >
            Delete plan
          </button>
          <button
            className="btn"
            onClick={() => {
              update((d) => {
                const id = uid('svc_');
                d.services.push({ ...structuredClone(svc), id, name: svc.name, date: nextSunday(), items: svc.items.map((x) => ({ ...x, id: uid('it_') })) });
                d.currentServiceId = id;
              });
              onClose();
            }}
          >
            Duplicate for next Sunday
          </button>
          <span className="grow" />
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <label className="field">
        <span>Date</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
    </Modal>
  );
}

function ItemEditor({ item, isNew, onClose, onSave }: { item: ServiceItem; isNew: boolean; onClose: () => void; onSave: (i: ServiceItem, isNew: boolean) => void }) {
  const lib = useLib();
  const [it, setIt] = useState<ServiceItem>(item);
  const set = (p: Partial<ServiceItem>) => setIt((x) => ({ ...x, ...p }) as ServiceItem);
  const themes = allThemes(lib.themes);
  return (
    <Modal
      title={isNew ? 'Add to service' : 'Edit item'}
      wide={it.type === 'giving'}
      onClose={onClose}
      footer={
        <>
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => onSave(it, isNew)}>
            {isNew ? 'Add' : 'Save'}
          </button>
        </>
      }
    >
      {it.type === 'header' && (
        <label className="field">
          <span>Section title</span>
          <input value={it.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
        </label>
      )}
      {it.type === 'slides' && (
        <>
          <label className="field">
            <span>Title</span>
            <input value={it.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
          </label>
          <label className="field">
            <span>Slides (put a line with --- between slides; **bold**, *italic*, __underline__)</span>
            <textarea rows={12} value={it.body} onChange={(e) => set({ body: e.target.value })} />
          </label>
        </>
      )}
      {it.type === 'countdown' && (
        <>
          <label className="field">
            <span>Text above the timer</span>
            <input value={it.label} onChange={(e) => set({ label: e.target.value })} autoFocus />
          </label>
          <label className="field">
            <span>Minutes</span>
            <input type="number" min={0.5} step={0.5} value={it.seconds / 60} onChange={(e) => set({ seconds: Math.round(Number(e.target.value) * 60) })} />
          </label>
        </>
      )}
      {it.type === 'giving' && <GivingFields />}
      {(it.type === 'song' || it.type === 'scripture' || it.type === 'slides' || it.type === 'countdown' || it.type === 'giving') && (
        <div className="field">
          <span>Text style for this item</span>
          <TextStyleBar value={it.style} onChange={(st) => set({ style: st } as Partial<ServiceItem>)} />
        </div>
      )}
      {(it.type === 'song' || it.type === 'scripture' || it.type === 'slides' || it.type === 'countdown' || it.type === 'giving') && (
        <label className="field">
          <span>Theme for this item</span>
          <select value={it.themeId ?? ''} onChange={(e) => set({ themeId: e.target.value || undefined } as Partial<ServiceItem>)}>
            <option value="">Default</option>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(it.type === 'slides' || it.type === 'deck') && (
        <label className="field">
          <span>When live, change slides by themselves (announcement loop)</span>
          <select value={it.loop ?? 0} onChange={(e) => set({ loop: Number(e.target.value) || undefined } as Partial<ServiceItem>)}>
            <option value={0}>No, I will click</option>
            {[5, 8, 10, 15, 20, 30, 60].map((n) => (
              <option key={n} value={n}>
                Every {n} seconds, then start again
              </option>
            ))}
          </select>
        </label>
      )}
      {it.type !== 'header' && it.type !== 'media' && it.type !== 'countdown' && (
        <label className="field">
          <span>Church logo on these slides</span>
          <select value={it.logo === undefined ? '' : it.logo ? 'on' : 'off'} onChange={(e) => set({ logo: e.target.value === '' ? undefined : e.target.value === 'on' } as Partial<ServiceItem>)}>
            <option value="">Use the logo settings</option>
            <option value="on">Show the logo</option>
            <option value="off">Hide the logo</option>
          </select>
        </label>
      )}
      {it.type !== 'header' && lib.lighting?.on && (
        <label className="field">
          <span>Lights when this goes live</span>
          <select value={it.light ?? ''} onChange={(e) => set({ light: e.target.value || undefined } as Partial<ServiceItem>)}>
            <option value="">{lib.lighting.follow ? 'Automatic (from lighting settings)' : 'Leave the lights as they are'}</option>
            {lib.lighting.scenes.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
          </select>
        </label>
      )}
      {it.type !== 'header' && (
        <label className="field">
          <span>Notes for the team (shown on stage display)</span>
          <input value={it.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
        </label>
      )}
    </Modal>
  );
}

function TemplatePicker({ onClose, onPick }: { onClose: () => void; onPick: (item: ServiceItem) => void }) {
  const lib = useLib();
  const branding = useBranding();
  const groups = [...new Set(TEMPLATES.map((t) => t.group))];
  return (
    <Modal title="Slide templates" wide onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        Pick a starting point. You can change the words and theme before adding it.
      </p>
      {groups.map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          <div className="template-grid">
            {TEMPLATES.filter((t) => t.group === g).map((t) => {
              const first = t.body.split(/^\s*---\s*$/m)[0].trim();
              return (
                <button
                  key={t.id}
                  className="template-card"
                  onClick={() => onPick({ id: uid('it_'), type: 'slides', title: t.title, body: t.body, themeId: t.themeId, ...(t.logo ? { logo: true } : {}) })}
                >
                  <SlideView slide={{ id: t.id, kind: 'text', text: first, logo: t.logo }} theme={resolveTheme(t.themeId, lib.themes, t.themeId)} branding={branding} still />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Modal>
  );
}
