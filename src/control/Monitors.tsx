import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { useCtl } from './ControlApp';
import { TextStyleBar } from './TextStyleBar';
import { useState } from 'react';

export function Monitors() {
  const ctl = useCtl();
  const p = ctl.preview;
  const l = ctl.live;
  const pSlide = p ? p.slides[p.index] : null;
  const lSlide = l ? l.slides[l.index] : null;
  const [textOpen, setTextOpen] = useState(false);
  const isVideo = lSlide?.kind === 'media' && lSlide.media?.kind === 'video';
  return (
    <div className="monitors">
      <div className="monitor">
        <div className="monitor-head">
          <span className="monitor-tag preview">PREVIEW</span>
          <span className="monitor-title">{p ? `${p.title} · ${pSlide?.label ?? ''}` : 'Nothing in preview'}</span>
        </div>
        <SlideView slide={pSlide} theme={p?.theme ?? null} timer={ctl.timer} className="monitor-screen" video={{ playing: false, seq: 0 }} branding={ctl.branding} redLetter={p?.red} />
        <div className="monitor-controls">
          <button className="icon-btn" disabled={!p || p.index <= 0} onClick={() => ctl.setPreviewIndex((p?.index ?? 0) - 1)} title="Previous slide in preview">
            <Icon name="left" />
          </button>
          <span className="muted small">{p ? `${p.index + 1} / ${p.slides.length}` : ''}</span>
          <button className="icon-btn" disabled={!p || p.index >= p.slides.length - 1} onClick={() => ctl.setPreviewIndex((p?.index ?? 0) + 1)} title="Next slide in preview">
            <Icon name="right" />
          </button>
          <button className={`icon-btn ${textOpen ? 'active' : ''}`} disabled={!p || p.item.type === 'media'} onClick={() => setTextOpen(!textOpen)} title="Text size, font, bold, italic…">
            <span style={{ fontWeight: 800, fontSize: 13 }}>Aa</span>
          </button>
          {p?.slides.some((x) => x.red) && (
            <button className={`btn xs red-toggle ${p.red ? 'on' : ''}`} onClick={() => ctl.setPreviewRed(!p.red)} title="Show the words of Jesus in red. Check the preview, then send it live.">
              <span className="red-dot" /> Red letters
            </button>
          )}
          <span className="grow" />
          <button className="btn btn-live go-live" disabled={!p} onClick={ctl.previewToLive} title="Send preview to the screens (Enter)">
            Go live <Icon name="right" />
          </button>
        </div>
        {textOpen && p && p.item.type !== 'media' && p.item.type !== 'header' && (
          <div className="monitor-textbar">
            <TextStyleBar compact value={'style' in p.item ? p.item.style : undefined} onChange={(st) => ctl.restyle('preview', st)} />
            <div className="muted xsmall">{ctl.live?.item.id === p.item.id ? 'Also changes what is live now.' : 'Applies to this whole item. Send it live when it looks right.'}</div>
          </div>
        )}
      </div>

      <div className="monitor">
        <div className="monitor-head">
          <span className="monitor-tag live">● LIVE</span>
          <span className="monitor-title">{l ? `${l.title} · ${lSlide?.label ?? ''}` : 'Screens are clear'}</span>
        </div>
        <div className="live-frame">
          <SlideView slide={lSlide} theme={l?.theme ?? null} black={ctl.flags.black} hideText={ctl.flags.hideText} timer={ctl.timer} video={ctl.video} className="monitor-screen" branding={ctl.branding} redLetter={l?.red} alert={ctl.alert} />
          {(ctl.flags.black || ctl.flags.hideText) && <div className="live-flag">{ctl.flags.black ? 'BLACK SCREEN' : 'TEXT HIDDEN'}</div>}
        </div>
        <div className="monitor-controls">
          <button className="icon-btn" disabled={!l} onClick={() => ctl.step(-1)} title="Previous slide (←)">
            <Icon name="left" />
          </button>
          <span className="muted small">{l ? `${l.index + 1} / ${l.slides.length}` : ''}</span>
          <button className="icon-btn" disabled={!l} onClick={() => ctl.step(1)} title="Next slide (→ or Space)">
            <Icon name="right" />
          </button>
          <select className={`auto-select ${ctl.auto ? 'on' : ''}`} value={ctl.auto} onChange={(e) => ctl.setAuto(Number(e.target.value))} title="Change slides automatically and loop (for announcements)">
            <option value={0}>Auto: off</option>
            {[5, 8, 10, 15, 20, 30, 60].map((n) => (
              <option key={n} value={n}>
                Loop {n}s
              </option>
            ))}
          </select>
          <span className="grow" />
          <button className={`btn sm ${ctl.flags.hideText ? 'on' : ''}`} onClick={() => ctl.setFlags({ hideText: !ctl.flags.hideText })} title="Hide text, keep background (C)">
            <Icon name="eyeOff" /> Text
          </button>
          <button className={`btn sm ${ctl.flags.black ? 'on' : ''}`} onClick={() => ctl.setFlags({ black: !ctl.flags.black })} title="Black screen (B)">
            Black
          </button>
          <button className="btn sm" onClick={ctl.clearAll} title="Clear everything (Esc)">
            Clear
          </button>
        </div>
        {isVideo && (
          <div className="monitor-controls video-controls">
            <Icon name="video" />
            <span className="muted small grow">Video</span>
            <button className="icon-btn" onClick={() => ctl.setVideo({ ...ctl.video, playing: !ctl.video.playing })} title={ctl.video.playing ? 'Pause' : 'Play'}>
              <Icon name={ctl.video.playing ? 'pause' : 'play'} />
            </button>
            <button className="icon-btn" onClick={() => ctl.setVideo({ playing: true, seq: ctl.video.seq + 1 })} title="Restart">
              <Icon name="restart" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
