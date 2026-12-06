// Song usage report for CCLI (or another licensing body): which songs were shown, how often, and when.
import { useMemo, useState } from 'react';
import { update, useLib } from '../lib/store';
import { usageCsv, usageReport } from '../lib/usage';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { addDays } from '../lib/planning';
import { today } from '../lib/util';

const PRESETS = [
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 3 months', days: 91 },
  { label: 'Last 6 months', days: 182 },
  { label: 'Last 12 months', days: 365 },
];

export function UsageReport({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const info = lib.ccliInfo ?? { licence: '', streamLicence: '', streams: false };
  const [to, setTo] = useState(today());
  const [from, setFrom] = useState(addDays(today(), -182));
  const [pd, setPd] = useState(false);
  const rows = useMemo(() => usageReport(lib.usage ?? [], from, to, pd), [lib.usage, from, to, pd]);
  const missing = rows.filter((r) => !r.ccli && !r.publicDomain).length;
  const setInfo = (p: Partial<typeof info>) => update((d) => void (d.ccliInfo = { ...info, ...p }));

  const exportCsv = async () => {
    const name = `song-usage-${from}-to-${to}.csv`;
    const csv = usageCsv(rows, info.streams);
    if (window.sp) {
      const ok = await window.sp.saveTextFile(name, csv);
      if (ok) toast('Report saved');
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = name;
      a.click();
    }
  };

  return (
    <Modal
      title="Song usage report"
      wide
      onClose={onClose}
      footer={
        <>
          <a className="btn" href="https://reporting.ccli.com/" target="_blank" rel="noreferrer">Open CCLI reporting</a>
          <div className="grow" />
          <button className="btn btn-primary" onClick={exportCsv} disabled={!rows.length}><Icon name="download" /> Save as spreadsheet (CSV)</button>
        </>
      }
    >
      <p className="muted small">Every song that goes live is noted once per day. Use this list when you report to CCLI (or your country's licensing body). Public domain hymns don't need reporting.</p>
      <div className="dz-row">
        <label className="field"><span>Church copyright licence number</span><input value={info.licence} onChange={(e) => setInfo({ licence: e.target.value })} placeholder="e.g. CCLI 1234567" /></label>
        <label className="field"><span>Streaming licence number</span><input value={info.streamLicence} onChange={(e) => setInfo({ streamLicence: e.target.value })} placeholder="If you livestream" /></label>
        <label className="check"><input type="checkbox" checked={info.streams} onChange={(e) => setInfo({ streams: e.target.checked })} /> We livestream our services</label>
      </div>
      <div className="dz-row">
        <label className="field"><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <div className="seg">
          {PRESETS.map((p) => <button key={p.days} className={from === addDays(to, -p.days) ? 'active' : ''} onClick={() => setFrom(addDays(to, -p.days))}>{p.label}</button>)}
        </div>
        <label className="check"><input type="checkbox" checked={pd} onChange={(e) => setPd(e.target.checked)} /> Include public domain</label>
      </div>
      {missing > 0 && <p className="warn small">{missing} song{missing === 1 ? ' has' : 's have'} no CCLI song number. Add it in the song editor (it is on SongSelect) so the report is complete.</p>}
      {!rows.length ? (
        <p className="muted">No songs shown in this period yet.</p>
      ) : (
        <table className="usage-table">
          <thead>
            <tr><th>Song</th><th>Author</th><th>CCLI #</th><th>Times shown</th>{info.streams && <th>Streamed</th>}<th>Dates</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.songId}>
                <td>{r.title}{r.publicDomain && <span className="pill">PD</span>}</td>
                <td className="muted">{r.author}</td>
                <td>{r.ccli || (r.publicDomain ? '' : <span className="warn">missing</span>)}</td>
                <td className="num">{r.count}</td>
                {info.streams && <td className="num">{r.count}</td>}
                <td className="muted small">{r.dates.slice(-6).join(', ')}{r.dates.length > 6 ? ' …' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
