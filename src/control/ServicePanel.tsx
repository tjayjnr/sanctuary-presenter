import { useState } from 'react';
import type { ServiceItem } from '../types';
import { update, useLib } from '../lib/store';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useCtl } from './ControlApp';
import { itemTitle } from './itemSlides';
import { nextSunday, uid } from '../lib/util';
import { allThemes } from '../lib/themes';

const ICON: Record<ServiceItem['type'], string> = {
  song: 'music',
  scripture: 'book',
  media: 'image',
  countdown: 'clock',
  slides: 'layers',
  header: 'text',
};

export function ServicePanel() {
  const lib = useLib();
  const ctl = useCtl();
  const svc = lib.services.find((s) => s.id === lib.currentServiceId)!;
  const [dragId, setDragId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [svcEdit, setSvcEdit] = useState(false);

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
      </div>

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
            <span>Slides (put a line with --- between slides)</span>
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
      {(it.type === 'song' || it.type === 'scripture' || it.type === 'slides' || it.type === 'countdown') && (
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
      {it.type !== 'header' && (
        <label className="field">
          <span>Notes for the team (shown on stage display)</span>
          <input value={it.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
        </label>
      )}
    </Modal>
  );
}
