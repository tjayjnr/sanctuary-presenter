// Switch the phone remote on or off and show the address, PIN and a QR code to scan.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import type { RemoteStatus } from './remote';

export function RemoteDialog({ onClose }: { onClose: () => void }) {
  const sp = window.spRemote;
  const [st, setSt] = useState<RemoteStatus | null>(null);
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sp) return;
    void sp.status().then(setSt);
    const t = setInterval(() => void sp.status().then(setSt), 3000);
    return () => clearInterval(t);
  }, [sp]);

  const url = st?.on && st.urls[0] ? `${st.urls[0]}?pin=${st.pin}` : '';
  useEffect(() => {
    if (!url) return setQr('');
    void QRCode.toDataURL(url, { margin: 1, width: 240 }).then(setQr);
  }, [url]);

  const toggle = async () => {
    if (!sp) return;
    setBusy(true);
    try {
      setSt(st?.on ? await sp.stop() : await sp.start(8787));
    } catch (e) {
      toast(`Could not start the phone remote: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Phone remote" onClose={onClose}>
      {!sp ? (
        <p>The phone remote works in the desktop app (Windows or Mac), because it needs to run a small server on your church network. Install the app from the website to use it.</p>
      ) : (
        <div className="remote-dialog">
          <p className="muted">Control slides from any phone or tablet on the same Wi‑Fi as this computer: next and back, jump to any song or scripture, black the screen, page the sermon notes and send messages to the stage display.</p>
          <label className="check big-toggle">
            <input type="checkbox" checked={!!st?.on} disabled={busy} onChange={toggle} />
            <span>{st?.on ? 'Phone remote is on' : 'Phone remote is off'}</span>
          </label>
          {st?.on && (
            <div className="remote-on">
              {qr && <img src={qr} alt="QR code to open the remote" className="remote-qr" />}
              <div className="remote-info">
                <div className="field"><span>Scan the code, or open this on the phone</span>
                  {st.urls.length ? st.urls.map((u) => <code key={u} className="remote-url">{u}</code>) : <p className="muted">No network found. Connect this computer to Wi‑Fi or a network cable.</p>}
                </div>
                <div className="field"><span>PIN</span><div className="remote-pin">{st.pin}</div></div>
                <p className="muted small">{st.clients ? `${st.clients} phone${st.clients === 1 ? '' : 's'} connected.` : 'No phones connected yet.'} A new PIN is made each time you switch the remote on. If Windows asks about the firewall, allow access on private networks. On a Mac, allow it when asked about devices on your local network.</p>
                <button className="btn sm" onClick={() => navigator.clipboard.writeText(url).then(() => toast('Link copied'))}><Icon name="copy" size={14} /> Copy link with PIN</button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
