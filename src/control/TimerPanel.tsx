import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { useCtl } from './ControlApp';
import { timerRemaining } from '../lib/live';
import { fmtTime, uid } from '../lib/util';

export function TimerPanel() {
  const ctl = useCtl();
  const t = ctl.timer;
  const [, tick] = useState(0);
  const [mins, setMins] = useState('5');
  const [until, setUntil] = useState('');
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);
  const rem = timerRemaining(t);

  const setDuration = (sec: number) => ctl.setTimer({ ...t, running: false, endsAt: null, remaining: sec });
  const start = () => ctl.setTimer({ ...t, running: true, endsAt: Date.now() + Math.max(0, t.remaining) * 1000 });
  const pause = () => ctl.setTimer({ ...t, running: false, endsAt: null, remaining: rem });
  const toClock = () => {
    if (!until) return;
    const [h, m] = until.split(':').map(Number);
    const target = new Date();
    target.setHours(h, m, 0, 0);
    if (target.getTime() < Date.now()) target.setDate(target.getDate() + 1);
    ctl.setTimer({ ...t, running: true, endsAt: target.getTime(), remaining: (target.getTime() - Date.now()) / 1000 });
  };
  const showOnScreen = () =>
    ctl.toLive({ id: uid('cd_'), type: 'countdown', seconds: Math.max(1, Math.round(rem)), label: t.label }, 0, false);

  return (
    <div className="timer-panel">
      <div className="timer-head">
        <Icon name="clock" />
        <span>Countdown</span>
        <span className="grow" />
        <span className={`timer-big ${rem < 60 && t.running ? 'warn' : ''} ${rem < 0 ? 'over' : ''}`}>{fmtTime(rem < 0 ? rem : Math.ceil(rem))}</span>
      </div>
      <div className="timer-row">
        {[1, 3, 5, 10, 15, 30].map((m) => (
          <button key={m} className="chip" onClick={() => setDuration(m * 60)}>
            {m}m
          </button>
        ))}
        <input className="mins" value={mins} onChange={(e) => setMins(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setDuration(Number(mins) * 60)} title="Minutes" />
        <button className="chip" onClick={() => setDuration(Number(mins) * 60)}>
          Set
        </button>
      </div>
      <div className="timer-row">
        {t.running ? (
          <button className="btn sm" onClick={pause}>
            <Icon name="pause" /> Pause
          </button>
        ) : (
          <button className="btn sm btn-primary" onClick={start}>
            <Icon name="play" /> Start
          </button>
        )}
        <button className="btn sm" onClick={() => setDuration(Number(mins) * 60 || 300)}>
          <Icon name="restart" /> Reset
        </button>
        <button className="btn sm btn-live" onClick={showOnScreen} title="Show the countdown full screen">
          <Icon name="monitor" /> Show on screen
        </button>
      </div>
      <div className="timer-row">
        <span className="muted small">Count down to</span>
        <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} />
        <button className="chip" onClick={toClock} disabled={!until}>
          Start
        </button>
      </div>
      <input className="timer-label" value={t.label} onChange={(e) => ctl.setTimer({ ...t, label: e.target.value })} placeholder="Text above the timer" />
      <div className="stage-msg">
        <Icon name="stage" />
        <input
          value={ctl.stageMessage}
          onChange={(e) => ctl.setStageMessage(e.target.value)}
          placeholder="Message to the stage display (e.g. 2 more minutes)"
        />
        {ctl.stageMessage && (
          <button className="icon-btn sm" onClick={() => ctl.setStageMessage('')} title="Clear message">
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
