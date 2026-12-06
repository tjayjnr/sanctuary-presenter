import { useEffect, useState } from 'react';
import type { UpdateStatus } from '../types';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { exportLibrary, importLibrary } from '../lib/store';
import { toast } from '../components/Toast';

const RELEASES = 'https://github.com/tjayjnr/sanctuary-presenter/releases/latest';

export function useUpdates() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' });
  const [version, setVersion] = useState(__APP_VERSION__);
  useEffect(() => {
    if (!window.sp?.onUpdateStatus) return;
    window.sp.appVersion().then(setVersion);
    window.sp.updateStatus().then(setStatus);
    return window.sp.onUpdateStatus(setStatus);
  }, []);
  return { status, version };
}

function describe(s: UpdateStatus) {
  switch (s.state) {
    case 'checking':
      return 'Checking for updates…';
    case 'none':
      return 'You have the latest version.';
    case 'downloading':
      return `Downloading version ${s.version ?? ''}… ${s.percent ?? 0}%`;
    case 'ready':
      return `Version ${s.version} is ready. It installs when you restart (or the next time you close the app).`;
    case 'manual':
      return `Version ${s.version} is out. Download it, open the file and drag Sanctuary Presenter into Applications to replace this one. Your songs, services and settings are kept.`;
    case 'error':
      return `Could not check for updates: ${s.message}`;
    case 'unavailable':
      return s.message ?? '';
    default:
      return 'Updates are checked automatically when the app starts.';
  }
}

export function AboutDialog({ onClose, updates }: { onClose: () => void; updates: ReturnType<typeof useUpdates> }) {
  const { status, version } = updates;
  const web = !window.sp;
  return (
    <Modal title="About & updates" onClose={onClose}>
      <div className="about">
        <div className="welcome-mark">✦</div>
        <div>
          <div className="about-name">Sanctuary Presenter</div>
          <div className="muted">
            Version {version} · {web ? 'Web version' : 'Desktop app'}
          </div>
        </div>
      </div>
      <h3>Software updates</h3>
      {web ? (
        <>
          <p className="muted">The web version is always up to date. Reload the page to get the newest changes.</p>
          <p className="muted small">
            For projectors, the phone remote, lighting and working offline, install the desktop app for Windows or Mac:{' '}
            <a href={RELEASES} target="_blank" rel="noreferrer">download page</a>.
          </p>
        </>
      ) : (
        <>
          <p className={status.state === 'error' ? 'error-text' : ''}>{describe(status)}</p>
          {status.state === 'downloading' && (
            <div className="progress">
              <div style={{ width: `${status.percent ?? 0}%` }} />
            </div>
          )}
          <div className="row-gap">
            <button className="btn btn-primary" disabled={status.state === 'checking' || status.state === 'downloading'} onClick={() => window.sp!.checkForUpdates()}>
              <Icon name="restart" /> Check for updates
            </button>
            {status.state === 'manual' && (
              <button className="btn btn-live" onClick={() => window.open(status.url || RELEASES, '_blank')}>
                <Icon name="download" /> Download version {status.version}
              </button>
            )}
            {status.state === 'ready' && (
              <button className="btn btn-live" onClick={() => window.sp!.installUpdate()}>
                <Icon name="download" /> Restart to update
              </button>
            )}
          </div>
          <p className="muted small">Updates download in the background and never install in the middle of a service. They install only when you click Restart, or when you close the app.</p>
        </>
      )}
      <h3>Backup</h3>
      <div className="row-gap">
        <button
          className="btn sm"
          onClick={async () => {
            const text = exportLibrary();
            const name = `sanctuary-backup-${new Date().toISOString().slice(0, 10)}.json`;
            if (window.sp) {
              if (await window.sp.saveTextFile(name, text)) toast('Backup saved');
            } else {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
              a.download = name;
              a.click();
            }
          }}
        >
          <Icon name="download" /> Save backup
        </button>
        <button
          className="btn sm"
          onClick={async () => {
            let text = '';
            if (window.sp) text = (await window.sp.openTextFiles({ title: 'Restore backup', filters: [{ name: 'Backup', extensions: ['json'] }] }))[0]?.text ?? '';
            else {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = '.json';
              text = await new Promise((res) => {
                input.onchange = async () => res((await input.files?.[0]?.text()) ?? '');
                input.click();
              });
            }
            if (!text) return;
            try {
              importLibrary(text);
              toast('Backup restored');
            } catch (e) {
              toast(String((e as Error).message), 'error');
            }
          }}
        >
          <Icon name="upload" /> Restore backup
        </button>
        <span className="muted small">Songs, themes, services and settings.</span>
      </div>
    </Modal>
  );
}
