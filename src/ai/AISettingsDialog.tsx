import { useState } from 'react';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import {
  CLAUDE_MODELS,
  OPENAI_IMAGE_MODELS,
  OPENAI_MODELS,
  runText,
  saveKey,
  setPrefs,
  useKeyStatus,
  usePrefs,
  type Provider,
} from './client';

const INFO: Record<Provider, { name: string; console: string; prefix: string }> = {
  anthropic: { name: 'Claude (Anthropic)', console: 'https://platform.claude.com/settings/keys', prefix: 'sk-ant-' },
  openai: { name: 'ChatGPT (OpenAI)', console: 'https://platform.openai.com/api-keys', prefix: 'sk-' },
};

export function AISettingsDialog({ onClose }: { onClose: () => void }) {
  const prefs = usePrefs();
  const keys = useKeyStatus();
  return (
    <Modal title="AI assistant settings" wide onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
      <p className="muted" style={{ marginTop: 0 }}>
        The assistant uses your church's own Claude or ChatGPT account, so you only pay for what you use (usually a few dollars a month).
        {window.spAI
          ? ' Keys are encrypted by this computer’s secure storage (Windows protection or the Mac keychain) and are only sent to Anthropic or OpenAI.'
          : ' In the web version keys are kept in this browser only. Use the desktop app on shared computers.'}
      </p>
      {keys && window.spAI && !keys.secure && <p className="error-text">Secure key storage is not available on this computer, so keys cannot be saved.</p>}
      <div className="ai-keys">
        {(['anthropic', 'openai'] as Provider[]).map((p) => (
          <KeyRow key={p} provider={p} saved={keys?.[p].saved ?? false} hint={keys?.[p].hint ?? ''} active={prefs.provider === p} />
        ))}
      </div>

      <h3>Which AI to use</h3>
      <div className="seg small" style={{ maxWidth: 420 }}>
        {(['anthropic', 'openai'] as Provider[]).map((p) => (
          <button key={p} className={prefs.provider === p ? 'active' : ''} onClick={() => setPrefs({ provider: p })}>
            {p === 'anthropic' ? 'Claude' : 'ChatGPT'}
          </button>
        ))}
      </div>
      <div className="grid3">
        <label className="field">
          <span>Claude model</span>
          <ModelPicker value={prefs.claudeModel} options={CLAUDE_MODELS} onChange={(v) => setPrefs({ claudeModel: v })} />
        </label>
        <label className="field">
          <span>ChatGPT model</span>
          <ModelPicker value={prefs.openaiModel} options={OPENAI_MODELS} onChange={(v) => setPrefs({ openaiModel: v })} />
        </label>
        <label className="field">
          <span>Picture model (OpenAI key needed)</span>
          <ModelPicker value={prefs.imageModel} options={OPENAI_IMAGE_MODELS} onChange={(v) => setPrefs({ imageModel: v })} />
        </label>
      </div>

      <h3>About your church</h3>
      <p className="muted small" style={{ marginTop: -4 }}>Optional. Helps the assistant match your church's name, tradition and style.</p>
      <div className="grid2">
        <label className="field">
          <span>Church name</span>
          <input value={prefs.churchName} placeholder="e.g. Grace Community Church" onChange={(e) => setPrefs({ churchName: e.target.value })} />
        </label>
        <label className="field">
          <span>Notes for the assistant</span>
          <input
            value={prefs.churchNotes}
            placeholder="e.g. Pentecostal, Ghana, English and Twi, KJV preferred, youthful style"
            onChange={(e) => setPrefs({ churchNotes: e.target.value })}
          />
        </label>
      </div>
    </Modal>
  );
}

function ModelPicker({ value, options, onChange }: { value: string; options: { id: string; name: string }[]; onChange: (v: string) => void }) {
  const known = options.some((o) => o.id === value);
  const [custom, setCustom] = useState(!known);
  if (custom)
    return (
      <div className="color-input">
        <input value={value} placeholder="model id" onChange={(e) => onChange(e.target.value.trim())} />
        <button className="btn sm" onClick={() => (setCustom(false), onChange(options[0].id))}>List</button>
      </div>
    );
  return (
    <select value={value} onChange={(e) => (e.target.value === '__custom' ? setCustom(true) : onChange(e.target.value))}>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.name}</option>
      ))}
      <option value="__custom">Other model id…</option>
    </select>
  );
}

function KeyRow({ provider, saved, hint, active }: { provider: Provider; saved: boolean; hint: string; active: boolean }) {
  const info = INFO[provider];
  const prefs = usePrefs();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    if (!key.trim()) return;
    if (!key.trim().startsWith(info.prefix)) {
      setTest({ ok: false, text: `That doesn't look like a ${info.name} key (they start with "${info.prefix}").` });
      return;
    }
    setBusy(true);
    try {
      await saveKey(provider, key);
      setKey('');
      toast(`${info.name} key saved`);
      await check();
    } catch (e) {
      setTest({ ok: false, text: String((e as Error).message) });
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    setTest(null);
    try {
      const model = provider === 'openai' ? prefs.openaiModel : prefs.claudeModel;
      await runText({ provider, model, system: 'Reply with the single word: ready', prompt: 'Connection test', effort: 'low' });
      setTest({ ok: true, text: `Connected. ${model} is ready.` });
    } catch (e) {
      setTest({ ok: false, text: String((e as Error).message) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`ai-key-card ${active ? 'active' : ''}`}>
      <div className="ai-key-head">
        <Icon name="key" />
        <b>{info.name}</b>
        {saved ? <span className="pill gold">Saved ••••{hint}</span> : <span className="pill">Not set</span>}
        <span className="grow" />
        <a className="small" href={info.console} target="_blank" rel="noreferrer">Get a key</a>
      </div>
      <div className="row-gap" style={{ marginTop: 8 }}>
        <input
          type="password"
          className="grow"
          value={key}
          autoComplete="off"
          spellCheck={false}
          placeholder={saved ? 'Paste a new key to replace the saved one' : `Paste your key (${info.prefix}…)`}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <button className="btn btn-primary sm" disabled={busy || !key.trim()} onClick={save}>Save</button>
        {saved && (
          <>
            <button className="btn sm" disabled={busy} onClick={check}>Test</button>
            <button
              className="btn sm"
              disabled={busy}
              onClick={async () => {
                await saveKey(provider, '');
                setTest(null);
                toast(`${info.name} key removed`);
              }}
            >
              Remove
            </button>
          </>
        )}
      </div>
      {busy && <div className="muted small" style={{ marginTop: 6 }}>Checking…</div>}
      {test && <div className={`small ${test.ok ? 'ai-ok' : 'error-text'}`} style={{ marginTop: 6 }}>{test.text}</div>}
    </div>
  );
}
