import { SlideView } from '../components/SlideView';
import { Icon } from '../components/Icon';
import { useCtl } from './ControlApp';

export function Monitors() {
  const ctl = useCtl();
  const p = ctl.preview;
  const l = ctl.live;
  const pSlide = p ? p.slides[p.index] : null;
  const lSlide = l ? l.slides[l.index] : null;
  const isVideo = lSlide?.kind === 'media' && lSlide.media?.kind === 'video';
  return (
    <div className="monitors">
      <div className="monitor">
        <div className="monitor-head">
          <span className="monitor-tag preview">PREVIEW</span>
          <span className="monitor-title">{p ? `${p.title} · ${pSlide?.label ?? ''}` : 'Nothing in preview'}</span>
        </div>
        <SlideView slide={pSlide} theme={p?.theme ?? null} timer={ctl.timer} className="monitor-screen" video={{ playing: false, seq: 0 }} />
        <div className="monitor-controls">
          <button className="icon-btn" disabled={!p || p.index <= 0} onClick={() => ctl.setPreviewIndex((p?.index ?? 0) - 1)} title="Previous slide in preview">
            <Icon name="left" />
          </button>
          <span className="muted small">{p ? `${p.index + 1} / ${p.slides.length}` : ''}</span>
          <button className="icon-btn" disabled={!p || p.index >= p.slides.length - 1} onClick={() => ctl.setPreviewIndex((p?.index ?? 0) + 1)} title="Next slide in preview">
            <Icon name="right" />
          </button>
          <span className="grow" />
          <button className="btn btn-live go-live" disabled={!p} onClick={ctl.previewToLive} title="Send preview to the screens (Enter)">
            Go live <Icon name="right" />
          </button>
        </div>
      </div>

      <div className="monitor">
        <div className="monitor-head">
          <span className="monitor-tag live">● LIVE</span>
          <span className="monitor-title">{l ? `${l.title} · ${lSlide?.label ?? ''}` : 'Screens are clear'}</span>
        </div>
        <div className="live-frame">
          <SlideView slide={lSlide} theme={l?.theme ?? null} black={ctl.flags.black} hideText={ctl.flags.hideText} timer={ctl.timer} video={ctl.video} className="monitor-screen" />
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
