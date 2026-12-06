import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';

// Spotify Connect: search and control playback on a Spotify app (this PC, a phone or a speaker).
// Spotify does not let apps show lyrics or play sound inside another program, so the music plays
// through the Spotify app and this panel is the remote control.

interface SpotifyBridge {
  status(): Promise<{ clientId: string; connected: boolean; redirect: string }>;
  login(clientId: string): Promise<boolean>;
  logout(): Promise<boolean>;
  api(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown): Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}
declare global {
  interface Window {
    spSpotify?: SpotifyBridge;
  }
}

const clean = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

interface Track {
  uri: string;
  name: string;
  artists: string;
  album: string;
  image?: string;
  ms: number;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toTrack = (t: any): Track => ({ uri: t.uri, name: t.name, artists: t.artists?.map((a: { name: string }) => a.name).join(', ') ?? '', album: t.album?.name ?? '', image: t.album?.images?.at(-1)?.url, ms: t.duration_ms });
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

export function MusicPanel() {
  const sp = window.spSpotify;
  const [status, setStatus] = useState<{ clientId: string; connected: boolean; redirect: string } | null>(null);
  const refresh = useCallback(() => sp?.status().then(setStatus), [sp]);
  useEffect(() => void refresh(), [refresh]);

  if (!sp)
    return (
      <div className="panel">
        <div className="empty">
          Spotify control works in the desktop app (Windows or Mac). Download it from the website, then open the Music tab there.
        </div>
      </div>
    );
  if (!status) return <div className="panel" />;
  return status.connected ? <Player sp={sp} onLogout={() => sp.logout().then(refresh)} /> : <Setup sp={sp} status={status} onDone={refresh} />;
}

function Setup({ sp, status, onDone }: { sp: SpotifyBridge; status: { clientId: string; redirect: string }; onDone: () => void }) {
  const [id, setId] = useState(status.clientId);
  const [busy, setBusy] = useState(false);
  return (
    <div className="panel">
      <div className="list music-setup">
        <div className="music-brand">
          <Icon name="music" size={22} />
          <div>
            <b>Connect Spotify</b>
            <div className="muted small">Search songs and control playback from here.</div>
          </div>
        </div>
        <ol className="steps">
          <li>
            You need <b>Spotify Premium</b> on the account that sets this up.
          </li>
          <li>
            Open{' '}
            <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
              developer.spotify.com/dashboard
            </a>
            , sign in and click <b>Create app</b>. Any name works, for example "Church presenter".
          </li>
          <li>
            Under <b>Redirect URIs</b> add exactly:
            <code className="copy" onClick={() => navigator.clipboard.writeText(status.redirect).then(() => toast('Copied'))} title="Click to copy">
              {status.redirect}
            </code>
            and tick <b>Web API</b>. Save.
          </li>
          <li>
            Copy the app's <b>Client ID</b> and paste it below. Up to 5 people can use one app: add their Spotify emails under <b>User management</b>.
          </li>
        </ol>
        <label className="field">
          <span>Client ID</span>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="32 letters and numbers" spellCheck={false} />
        </label>
        <button
          className="btn btn-primary"
          disabled={busy || !id.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await sp.login(id);
              toast('Spotify connected');
              onDone();
            } catch (e) {
              toast(clean(e), 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Waiting for you to sign in in the browser…' : 'Connect Spotify'}
        </button>
        <p className="muted small">
          Music plays through the Spotify app (on this PC, a phone or a speaker), so keep Spotify open. Spotify does not allow lyrics to be shown in other apps; for lyrics use the Songs tab or import from CCLI SongSelect.
        </p>
      </div>
    </div>
  );
}

function Player({ sp, onLogout }: { sp: SpotifyBridge; onLogout: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [offset, setOffset] = useState(0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [now, setNow] = useState<any>(null);
  const [devices, setDevices] = useState<{ id: string; name: string; type: string; is_active: boolean; volume_percent: number }[]>([]);
  const [err, setErr] = useState('');

  const call = useCallback(
    async (method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown) => {
      try {
        const r = await sp.api(method, path, body);
        setErr('');
        return r;
      } catch (e) {
        setErr(clean(e));
        return undefined;
      }
    },
    [sp],
  );

  const poll = useCallback(async () => {
    const s = await sp.api('GET', '/me/player').catch(() => null);
    setNow(s);
  }, [sp]);
  useEffect(() => {
    poll();
    const t = setInterval(poll, 3000);
    return () => clearInterval(t);
  }, [poll]);
  const loadDevices = useCallback(async () => setDevices((await call('GET', '/me/player/devices'))?.devices ?? []), [call]);
  useEffect(() => void loadDevices(), [loadDevices]);

  const search = async (more = false) => {
    const off = more ? offset + 10 : 0;
    const r = await call('GET', `/search?type=track&limit=10&offset=${off}&q=${encodeURIComponent(q)}`);
    const items: Track[] = (r?.tracks?.items ?? []).map(toTrack);
    setResults(more ? [...results, ...items] : items);
    setOffset(off);
  };
  const play = async (uri: string) => {
    const dev = devices.find((d) => d.is_active) ?? devices[0];
    await call('PUT', `/me/player/play${dev ? `?device_id=${dev.id}` : ''}`, { uris: [uri] });
    setTimeout(poll, 600);
  };
  const ctl = async (what: 'play' | 'pause' | 'next' | 'previous') => {
    await call(what === 'next' || what === 'previous' ? 'POST' : 'PUT', `/me/player/${what}`);
    setTimeout(poll, 500);
  };

  const item = now?.item ? toTrack(now.item) : null;
  return (
    <div className="panel">
      <div className="panel-head">
        <div className="search grow">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && q.trim() && search()} placeholder="Search Spotify songs (Enter)" />
        </div>
      </div>
      {err && <div className="music-err">{err}</div>}
      <div className="list">
        {results.length === 0 && <div className="empty">Search for a song, then click it to play on Spotify.</div>}
        {results.map((t) => (
          <div key={t.uri} className={`track ${item?.uri === t.uri ? 'playing' : ''}`} onClick={() => play(t.uri)} title="Play now">
            {t.image ? <img src={t.image} alt="" /> : <div className="track-art" />}
            <div className="track-text">
              <div className="track-name">{t.name}</div>
              <div className="muted small">{t.artists}</div>
            </div>
            <span className="muted small">{mmss(t.ms)}</span>
          </div>
        ))}
        {results.length >= 10 && results.length % 10 === 0 && (
          <button className="btn sm" style={{ margin: 8 }} onClick={() => search(true)}>
            More results
          </button>
        )}
      </div>
      <div className="now-playing">
        <div className="np-row">
          {item?.image ? <img src={item.image} alt="" /> : <div className="track-art" />}
          <div className="track-text">
            <div className="track-name">{item?.name ?? 'Nothing playing'}</div>
            <div className="muted small">{item ? item.artists : 'Open Spotify on this computer or a phone'}</div>
          </div>
        </div>
        {item && (
          <div className="np-progress">
            <div style={{ width: `${Math.min(100, ((now?.progress_ms ?? 0) / item.ms) * 100)}%` }} />
          </div>
        )}
        <div className="np-controls">
          <button className="icon-btn" onClick={() => ctl('previous')} title="Previous">
            <Icon name="left" />
          </button>
          <button className="btn btn-primary np-play" onClick={() => ctl(now?.is_playing ? 'pause' : 'play')} title={now?.is_playing ? 'Pause' : 'Play'}>
            <Icon name={now?.is_playing ? 'pause' : 'play'} />
          </button>
          <button className="icon-btn" onClick={() => ctl('next')} title="Next">
            <Icon name="right" />
          </button>
          <input
            type="range"
            min={0}
            max={100}
            defaultValue={now?.device?.volume_percent ?? 70}
            key={now?.device?.id}
            title="Volume"
            onMouseUp={(e) => call('PUT', `/me/player/volume?volume_percent=${(e.target as HTMLInputElement).value}`)}
            className="grow"
          />
        </div>
        <div className="np-controls">
          <select
            className="grow"
            value={devices.find((d) => d.is_active)?.id ?? ''}
            onFocus={loadDevices}
            onChange={(e) => call('PUT', '/me/player', { device_ids: [e.target.value], play: false }).then(() => setTimeout(loadDevices, 600))}
            title="Where the music plays"
          >
            <option value="" disabled>
              {devices.length ? 'Choose a speaker' : 'No Spotify devices found'}
            </option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.type})
              </option>
            ))}
          </select>
          <button className="btn xs" onClick={onLogout} title="Disconnect Spotify">
            Disconnect
          </button>
        </div>
      </div>
    </div>
  );
}
