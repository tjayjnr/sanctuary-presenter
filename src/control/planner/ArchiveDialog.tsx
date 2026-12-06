// Service archive settings: where past services are saved, and saving them now.
import { useEffect, useState } from 'react';
import type { Library } from '../../types';
import { getLib, update, useLib } from '../../lib/store';
import { archiveService, servicesToArchive, type ArchiveStatus } from '../../lib/archive';
import { niceDate } from '../../lib/planning';
import { today } from '../../lib/util';
import { Modal } from '../../components/Modal';
import { Icon } from '../../components/Icon';
import { toast } from '../../components/Toast';

const conf = (l: Library) => l.archive ?? { mode: 'off' as const, auto: true, done: {} };

async function runArchive(ids: string[] | null, quiet: boolean) {
  const l = getLib();
  const c = conf(l);
  if (c.mode === 'off' && window.spArchive) return 0;
  const list = ids ? l.services.filter((s) => ids.includes(s.id)) : servicesToArchive(l, today());
  let n = 0;
  for (const s of list) {
    try {
      const where = await archiveService(s, getLib(), c.mode === 'drive' ? 'drive' : 'folder');
      update((d) => void ((d.archive ??= { ...c, done: {} }).done[s.id] = where || new Date().toISOString()));
      n++;
    } catch (e) {
      if (!quiet) toast(`Could not archive ${s.name}: ${(e as Error).message}`, 'error');
      else console.warn('archive', e);
      break;
    }
  }
  if (n && !quiet) toast(`Archived ${n} service${n === 1 ? '' : 's'}`);
  return n;
}

/** Archives past services in the background when automatic archiving is on (desktop app). */
export function useAutoArchive() {
  useEffect(() => {
    if (!window.spArchive) return;
    let busy = false;
    const tick = async () => {
      const c = conf(getLib());
      if (busy || !c.auto || c.mode === 'off') return;
      busy = true;
      const n = await runArchive(null, true).catch(() => 0);
      if (n) toast(`Saved ${n} past service${n === 1 ? '' : 's'} to the archive`);
      busy = false;
    };
    const first = setTimeout(tick, 20_000);
    const id = setInterval(tick, 15 * 60_000);
    return () => (clearTimeout(first), clearInterval(id));
  }, []);
}

export function ArchiveDialog({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const c = conf(lib);
  const sp = window.spArchive;
  const [st, setSt] = useState<ArchiveStatus | null>(null);
  const [cid, setCid] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => void sp?.status().then((x) => (setSt(x), setCid(x.drive.clientId))), [sp]);
  const setC = (p: Partial<typeof c>) => update((d) => void (d.archive = { ...conf(d), ...p }));
  const pending = servicesToArchive(lib, today());
  const recent = [...lib.services].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  const login = async () => {
    setBusy(true);
    try {
      setSt(await sp!.driveLogin(cid, secret));
      setSecret('');
      setC({ mode: 'drive' });
      toast('Google Drive connected');
    } catch (e) {
      toast((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Service archive" wide onClose={onClose}>
      <p className="muted">After each service, keep a copy of the order of service, songs and lyrics, scriptures, sermon notes and who served, in a folder named by date. Handy for records, the next pastor's planning, and copyright reporting.</p>
      {!sp ? (
        <p className="muted small">In the web version you can download any service as a zip below. The desktop app can save them automatically to Google Drive or any folder.</p>
      ) : (
        <>
          <div className="seg" style={{ marginBottom: 12 }}>
            {(['off', 'folder', 'drive'] as const).map((m) => <button key={m} className={c.mode === m ? 'active' : ''} onClick={() => setC({ mode: m })}>{m === 'off' ? 'Off' : m === 'folder' ? 'A folder on this computer' : 'Google Drive (sign in)'}</button>)}
          </div>
          {c.mode === 'folder' && (
            <div className="plan-card">
              <p className="small">Pick your <b>Google Drive</b> folder (installed with Google Drive for desktop), OneDrive or Dropbox, and archives sync to the cloud by themselves. No sign-in needed.</p>
              <div className="dz-row">
                <code className="remote-url" style={{ flex: 1 }}>{st?.dir || 'No folder chosen'}</code>
                <button className="btn sm btn-primary" onClick={async () => setSt(await sp.pickFolder())}>Choose folder</button>
                {st?.dir && <button className="btn sm" onClick={() => void sp.openFolder()}>Open</button>}
              </div>
            </div>
          )}
          {c.mode === 'drive' && (
            <div className="plan-card">
              {st?.drive.connected ? (
                <div className="dz-row">
                  <span>Connected to Google Drive{st.drive.email ? ` as ${st.drive.email}` : ''}. Archives go to the folder “Sanctuary service archive”.</span>
                  <div className="grow" />
                  <button className="btn sm" onClick={async () => setSt(await sp.driveLogout())}>Disconnect</button>
                </div>
              ) : (
                <>
                  <ol className="small setup-steps">
                    <li>Go to <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">Google Cloud console</a>, make a project, and enable the <b>Google Drive API</b>.</li>
                    <li>Under <b>Google Auth Platform</b>, set up the consent screen (External, Testing is fine) and add your church Google account as a test user.</li>
                    <li>Under <b>Clients</b>, create an OAuth client of type <b>Desktop app</b>. Copy its Client ID and Client secret below.</li>
                  </ol>
                  <div className="dz-row">
                    <label className="field"><span>Client ID</span><input value={cid} onChange={(e) => setCid(e.target.value)} placeholder="….apps.googleusercontent.com" /></label>
                    <label className="field"><span>Client secret</span><input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} /></label>
                    <button className="btn btn-primary sm" disabled={busy || !cid || !secret} onClick={login}>{busy ? 'Waiting for Google…' : 'Connect'}</button>
                  </div>
                  <p className="muted small">The app only asks to see files it creates. Your secret and sign-in are encrypted on this computer.</p>
                </>
              )}
            </div>
          )}
          {c.mode !== 'off' && (
            <label className="check" style={{ margin: '10px 0' }}><input type="checkbox" checked={c.auto} onChange={(e) => setC({ auto: e.target.checked })} /> Archive each service automatically the day after</label>
          )}
        </>
      )}
      <div className="dz-title">Services</div>
      <table className="usage-table">
        <tbody>
          {recent.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td className="muted">{niceDate(s.date)}</td>
              <td>{c.done[s.id] ? <span className="pill ok-pill">Archived</span> : <span className="muted small">Not yet</span>}</td>
              <td style={{ textAlign: 'right' }}>
                <button className="btn sm" disabled={!!sp && c.mode === 'off'} onClick={() => runArchive([s.id], false)}><Icon name={sp ? 'upload' : 'download'} size={14} /> {sp ? 'Archive now' : 'Download'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sp && c.mode !== 'off' && pending.length > 0 && (
        <button className="btn sm" style={{ marginTop: 10 }} onClick={() => runArchive(null, false)}>Archive all {pending.length} past services not saved yet</button>
      )}
    </Modal>
  );
}
