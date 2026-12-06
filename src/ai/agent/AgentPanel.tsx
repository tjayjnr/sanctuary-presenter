import { useEffect, useRef, useState } from 'react';
import { MOD } from '../../lib/util';
import { Icon } from '../../components/Icon';
import { toast } from '../../components/Toast';
import { useCtl } from '../../control/ControlApp';
import { AISettingsDialog } from '../AISettingsDialog';
import { AssistantDialog } from '../AssistantDialog';
import { CLAUDE_MODELS, OPENAI_MODELS, activeProvider, modelFor, useKeyStatus, usePrefs } from '../client';
import { newConversation, runTurn, undoTurn, type Conversation, type Mode, type ToolStep, type Turn } from './agent';
import '../ai.css';
import './agent.css';

// The conversation lives outside the component so closing the panel doesn't lose it.
let conversation: Conversation | null = null;
const MODE_KEY = 'sanctuary-ai-mode';

const SUGGESTIONS = [
  'Build next Sunday\'s service: a welcome slide, 3 hymns about grace, Psalm 23, and a 5 minute countdown at the start',
  'Make a calm, dark theme for communion and use it for all songs',
  'Find 3 verses about hope and add them after the sermon',
  'Design a flier for youth night, Friday 7pm in the main hall, and add it to the service',
];

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const ctl = useCtl();
  const ctlRef = useRef(ctl);
  ctlRef.current = ctl;
  const prefs = usePrefs();
  const keys = useKeyStatus();
  const provider = activeProvider(keys, prefs);
  const model = provider ? modelFor(provider, prefs) : '';
  const [, force] = useState(0);
  const rerender = () => force((x) => x + 1);
  const [text, setText] = useState('');
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) as Mode) || 'auto');
  const [running, setRunning] = useState(false);
  const [settings, setSettings] = useState(false);
  const [studio, setStudio] = useState(false);
  const stopped = useRef(false);
  const pending = useRef(new Map<string, (ok: boolean) => void>());
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const setMode = (m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };

  // Start a conversation as soon as a provider is available; an unused one follows model changes.
  if (provider && !running && (!conversation || (conversation.turns.length === 0 && (conversation.provider !== provider || conversation.model !== model)))) {
    conversation = newConversation(provider, model);
  }
  const conv = conversation;
  const switched = conv && provider && (conv.provider !== provider || conv.model !== model);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  });
  useEffect(() => input.current?.focus(), []);

  const send = async (msg = text) => {
    const m = msg.trim();
    if (!m || running || !provider) return;
    if (!conversation || switched) conversation = newConversation(provider, model);
    setText('');
    stopped.current = false;
    setRunning(true);
    await runTurn(conversation, m, {
      ctx: { ctl: () => ctlRef.current, canMakePictures: !!keys?.openai.saved },
      prefs,
      mode,
      onUpdate: rerender,
      isStopped: () => stopped.current,
      approve: (step) => new Promise<boolean>((resolve) => pending.current.set(step.id, resolve)),
    });
    setRunning(false);
    input.current?.focus();
  };

  const stop = () => {
    stopped.current = true;
    for (const r of pending.current.values()) r(false);
    pending.current.clear();
    rerender();
  };

  const answer = (step: ToolStep, ok: boolean) => {
    pending.current.get(step.id)?.(ok);
    pending.current.delete(step.id);
  };

  const modelName = [...CLAUDE_MODELS, ...OPENAI_MODELS].find((x) => x.id === model)?.name.replace(/ \(.*\)/, '') ?? model;

  return (
    <aside className="agent">
      <div className="agent-head">
        <Icon name="wand" />
        <b>Assistant</b>
        <span className="grow" />
        <button className="icon-btn sm" title="Design tools: flier, theme, lyrics and sermon studios" onClick={() => setStudio(true)}>
          <Icon name="layers" size={15} />
        </button>
        <button
          className="icon-btn sm"
          title="New conversation"
          disabled={running}
          onClick={() => {
            conversation = provider ? newConversation(provider, model) : null;
            rerender();
          }}
        >
          <Icon name="plus" size={15} />
        </button>
        <button className="icon-btn sm" title="AI settings: keys and models" onClick={() => setSettings(true)}>
          <Icon name="key" size={15} />
        </button>
        <button className="icon-btn sm" title={`Close (${MOD}K)`} onClick={onClose}>
          <Icon name="x" size={15} />
        </button>
      </div>

      <div className="agent-body">
        {keys && !provider && (
          <div className="agent-empty">
            <div className="welcome-mark">✦</div>
            <h3>Connect Claude or ChatGPT</h3>
            <p className="muted">Paste an API key from your church's Anthropic or OpenAI account and the assistant can build services, add songs and scripture, make slides, themes and fliers for you.</p>
            <button className="btn btn-primary" onClick={() => setSettings(true)}>
              <Icon name="key" /> Add a key
            </button>
          </div>
        )}
        {provider && (!conv || conv.turns.length === 0) && (
          <div className="agent-empty">
            <p className="muted">Tell me what you need in plain words. I'll do it in the app and show each step. You can undo anything I change.</p>
            <div className="agent-suggest">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} disabled={running}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {conv?.turns.map((t, i) => (
          <TurnView key={t.id} turn={t} last={i === conv.turns.length - 1} onAnswer={answer} onRetry={() => send(t.user)} running={running} />
        ))}
        {switched && conv && conv.turns.length > 0 && <div className="agent-note">Model changed. Your next message starts a new conversation.</div>}
        <div ref={end} />
      </div>

      {provider && (
        <div className="agent-input">
          <textarea
            ref={input}
            rows={3}
            value={text}
            placeholder={running ? 'Working… you can type your next request' : 'Ask me to build a service, add songs or scripture, make slides, themes or fliers…'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
              e.stopPropagation();
            }}
          />
          <div className="agent-input-bar">
            <div className="seg small agent-mode" title="Ask first: I ask before every change. Auto: I make changes straight away. Going live and deleting always ask.">
              <button className={mode === 'ask' ? 'active' : ''} onClick={() => setMode('ask')}>Ask first</button>
              <button className={mode === 'auto' ? 'active' : ''} onClick={() => setMode('auto')}>Auto</button>
            </div>
            <button className="agent-model" onClick={() => setSettings(true)} title="Change model">{modelName}</button>
            <span className="grow" />
            {running ? (
              <button className="btn sm" onClick={stop}>
                <Icon name="pause" size={13} /> Stop
              </button>
            ) : (
              <button className="btn btn-primary sm" disabled={!text.trim()} onClick={() => send()}>
                Send
              </button>
            )}
          </div>
        </div>
      )}
      {settings && <AISettingsDialog onClose={() => setSettings(false)} />}
      {studio && <AssistantDialog onClose={() => setStudio(false)} />}
    </aside>
  );
}

function TurnView({ turn, last, onAnswer, onRetry, running }: { turn: Turn; last: boolean; onAnswer: (s: ToolStep, ok: boolean) => void; onRetry: () => void; running: boolean }) {
  const changes = turn.steps.filter((s) => s.kind === 'tool' && s.risk !== 'read' && s.status === 'done').length;
  return (
    <div className="agent-turn">
      <div className="agent-user">{turn.user}</div>
      {turn.steps.map((s) =>
        s.kind === 'text' ? (
          <div key={s.id} className="agent-text">{s.text}</div>
        ) : (
          <StepView key={s.id} step={s} onAnswer={onAnswer} />
        ),
      )}
      {turn.status === 'running' && !turn.steps.some((s) => s.kind === 'tool' && s.status === 'waiting') && (
        <div className="agent-working">
          <span className="ai-spinner" /> Working…
        </div>
      )}
      {turn.status === 'error' && (
        <div className="agent-error">
          {turn.error}
          {last && !running && (
            <button className="btn xs" onClick={onRetry}>Try again</button>
          )}
        </div>
      )}
      {turn.status === 'stopped' && <div className="agent-note">Stopped.</div>}
      {turn.status !== 'running' && turn.undo && (
        <div className="agent-turn-foot">
          {turn.undone ? (
            <span className="muted xsmall">Changes undone</span>
          ) : (
            <button
              className="btn xs"
              title="Put the songs, service, themes and settings back as they were before this request"
              onClick={() => {
                undoTurn(turn);
                toast('Undone');
              }}
            >
              <Icon name="restart" size={12} /> Undo {changes > 1 ? `${changes} changes` : 'change'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function StepView({ step, onAnswer }: { step: ToolStep; onAnswer: (s: ToolStep, ok: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const icon =
    step.status === 'running' ? <span className="ai-spinner sm" /> :
    step.status === 'done' ? <Icon name="check" size={13} /> :
    step.status === 'waiting' ? <Icon name="clock" size={13} /> :
    <Icon name="x" size={13} />;
  return (
    <div className={`agent-step ${step.status} ${step.risk}`}>
      <button className="agent-step-row" onClick={() => setOpen((o) => !o)} title="Show details">
        <span className="agent-step-icon">{icon}</span>
        <span className="agent-step-label">{step.status === 'done' && step.summary ? step.summary : step.label}</span>
      </button>
      {step.status === 'error' && <div className="agent-step-err">{step.error}</div>}
      {step.status === 'denied' && <div className="agent-step-err">Not allowed</div>}
      {step.status === 'waiting' && (
        <div className="agent-approve">
          <div>{step.risk === 'ask' ? 'Allow this?' : 'Make this change?'}</div>
          <div className="row-gap" style={{ marginTop: 6 }}>
            <button className={`btn sm ${step.name === 'go_live' ? 'btn-live' : 'btn-primary'}`} onClick={() => onAnswer(step, true)}>
              Allow
            </button>
            <button className="btn sm" onClick={() => onAnswer(step, false)}>Deny</button>
          </div>
        </div>
      )}
      {open && <pre className="agent-step-detail">{step.name}({JSON.stringify(step.input, null, 2)})</pre>}
    </div>
  );
}
