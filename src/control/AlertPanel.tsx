import { useState } from 'react';
import type { ScreenAlert } from '../types';
import { Icon } from '../components/Icon';
import { useCtl } from './ControlApp';

const PRESETS: { label: string; text: string; tone: ScreenAlert['tone']; style: ScreenAlert['style'] }[] = [
  { label: 'Nursery', text: 'Parent of child number ___, please come to the nursery', tone: 'info', style: 'banner' },
  { label: 'Car', text: 'The owner of car ___, please see an usher', tone: 'info', style: 'banner' },
  { label: 'Welcome', text: 'Welcome! Please silence your phones. Service begins shortly.', tone: 'info', style: 'ticker' },
  { label: 'Evacuate', text: 'Please leave the building calmly by the nearest exit and follow the ushers', tone: 'urgent', style: 'full' },
  { label: 'Medical', text: 'Is there a doctor or nurse present? Please come to the front', tone: 'urgent', style: 'banner' },
];

/** Messages over everything on the audience screens: nursery calls, notices and emergencies. */
export function AlertPanel() {
  const ctl = useCtl();
  const [text, setText] = useState('');
  const [style, setStyle] = useState<ScreenAlert['style']>('banner');
  const [tone, setTone] = useState<ScreenAlert['tone']>('info');
  const on = !!ctl.alert;
  return (
    <div className="alert-panel">
      <div className="timer-head">
        <Icon name="live" />
        <span>Message on screen</span>
        <span className="grow" />
        {on && <span className="pill live">SHOWING</span>}
      </div>
      <div className="alert-presets">
        {PRESETS.map((p) => (
          <button key={p.label} className={`chip ${p.tone === 'urgent' ? 'danger' : ''}`} onClick={() => (setText(p.text), setStyle(p.style), setTone(p.tone))}>
            {p.label}
          </button>
        ))}
      </div>
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message for the audience screens" />
      <div className="timer-row">
        <select value={style} onChange={(e) => setStyle(e.target.value as ScreenAlert['style'])}>
          <option value="banner">Banner at top</option>
          <option value="ticker">Scrolling ticker</option>
          <option value="full">Full screen</option>
        </select>
        <select value={tone} onChange={(e) => setTone(e.target.value as ScreenAlert['tone'])}>
          <option value="info">Notice (blue)</option>
          <option value="urgent">Emergency (red)</option>
        </select>
        <span className="grow" />
        {on ? (
          <button className="btn sm" onClick={() => ctl.setAlert(null)}>
            Hide
          </button>
        ) : (
          <button className={`btn sm ${tone === 'urgent' ? 'btn-live' : 'btn-primary'}`} disabled={!text.trim()} onClick={() => ctl.setAlert({ text: text.trim(), style, tone })}>
            Show
          </button>
        )}
      </div>
    </div>
  );
}
