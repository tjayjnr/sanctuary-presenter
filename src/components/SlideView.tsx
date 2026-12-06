import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LiveState, Slide, Theme } from '../types';
import { timerRemaining } from '../lib/live';
import { fmtTime } from '../lib/util';

export const W = 1920;
export const H = 1080;

/** Scales a 1920x1080 canvas to fit its parent, keeping 16:9. */
export function Stage16x9({ children, className = '', style }: { children: React.ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setScale(Math.min(el.clientWidth / W, el.clientHeight / H) || 0);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={`stage16x9 ${className}`} style={style}>
      <div className="stage-canvas" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})`, visibility: scale ? 'visible' : 'hidden' }}>
        {children}
      </div>
    </div>
  );
}

function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function Background({ theme, still, muted = true }: { theme: Theme; still?: boolean; muted?: boolean }) {
  const b = theme.bg;
  const [c0, c1, c2] = [b.colors[0] ?? '#000', b.colors[1] ?? b.colors[0] ?? '#000', b.colors[2] ?? b.colors[1] ?? '#000'];
  const vars = { '--c0': c0, '--c1': c1, '--c2': c2 } as CSSProperties;
  const bokeh = useMemo(() => {
    const r = rand(7);
    return Array.from({ length: 18 }, (_, i) => ({
      left: `${r() * 100}%`,
      top: `${r() * 100}%`,
      size: 60 + r() * 260,
      delay: -r() * 30,
      dur: 18 + r() * 24,
      color: i % 3 ? 'var(--c1)' : 'var(--c2)',
      opacity: 0.18 + r() * 0.35,
    }));
  }, []);
  const stars = useMemo(() => {
    const r = rand(11);
    const mk = (n: number) => Array.from({ length: n }, () => `${Math.round(r() * 1920)}px ${Math.round(r() * 2160)}px var(--c2)`).join(',');
    return [mk(160), mk(70)];
  }, []);

  let inner: React.ReactNode = null;
  let style: CSSProperties = { background: b.color };
  if (b.type === 'gradient') style = { background: `linear-gradient(${b.angle}deg, ${c0}, ${c1}, ${c2})` };
  if (b.type === 'image' && b.url) {
    style = { background: '#000' };
    inner = <div className="bg-media" style={{ backgroundImage: `url("${b.url}")`, filter: b.blur ? `blur(${b.blur}px)` : undefined }} />;
  }
  if (b.type === 'video' && b.url) {
    style = { background: '#000' };
    inner = <video className="bg-media" src={b.url} autoPlay loop muted={muted} playsInline style={{ filter: b.blur ? `blur(${b.blur}px)` : undefined }} />;
  }
  if (b.type === 'motion') {
    style = { background: c0 };
    const m = b.motion ?? 'aurora';
    if (m === 'aurora')
      inner = (
        <>
          <div className="mo-blob a" />
          <div className="mo-blob b" />
          <div className="mo-blob c" />
        </>
      );
    if (m === 'waves')
      inner = (
        <>
          <div className="mo-wave w1" />
          <div className="mo-wave w2" />
          <div className="mo-wave w3" />
        </>
      );
    if (m === 'bokeh')
      inner = bokeh.map((p, i) => (
        <div
          key={i}
          className="mo-bokeh"
          style={{ left: p.left, top: p.top, width: p.size, height: p.size, background: p.color, opacity: p.opacity, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
        />
      ));
    if (m === 'stars')
      inner = (
        <>
          <div className="mo-starglow" />
          <div className="mo-stars s1" style={{ boxShadow: stars[0] }} />
          <div className="mo-stars s2" style={{ boxShadow: stars[1] }} />
        </>
      );
    if (m === 'rays')
      inner = (
        <>
          <div className="mo-rays" />
          <div className="mo-rayglow" />
        </>
      );
  }
  return (
    <div className={`bg-layer motion-${b.type === 'motion' ? b.motion : 'none'} ${still ? 'still' : ''}`} style={{ ...vars, ...style }}>
      {inner}
      {b.overlay > 0 && <div className="bg-overlay" style={{ opacity: b.overlay }} />}
    </div>
  );
}

function textStyle(theme: Theme, size: number): CSSProperties {
  const f = theme.font;
  return {
    fontFamily: `"${f.family}", "Segoe UI", sans-serif`,
    fontWeight: f.weight,
    fontSize: size,
    color: f.color,
    lineHeight: f.lineHeight,
    letterSpacing: f.letterSpacing,
    textTransform: f.uppercase ? 'uppercase' : 'none',
    fontStyle: f.italic ? 'italic' : 'normal',
    textAlign: theme.align,
    textShadow: theme.shadow ? '0 4px 24px rgba(0,0,0,.55), 0 2px 6px rgba(0,0,0,.6)' : 'none',
    WebkitTextStroke: theme.outline ? `${theme.outline}px rgba(0,0,0,.85)` : undefined,
    paintOrder: 'stroke fill',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  };
}

// Re-measure text when web fonts finish loading (widths change once the real font arrives).
let fontVersion = 0;
const fontListeners = new Set<() => void>();
if (typeof document !== 'undefined' && document.fonts) {
  const bump = () => {
    fontVersion++;
    fontListeners.forEach((l) => l());
  };
  document.fonts.addEventListener('loadingdone', bump);
  document.fonts.ready.then(bump);
}
function useFontVersion() {
  const [v, setV] = useState(fontVersion);
  useEffect(() => {
    const l = () => setV(fontVersion);
    fontListeners.add(l);
    return () => void fontListeners.delete(l);
  }, []);
  return v;
}

/** Text block that shrinks its font until it fits the box. */
function FitText({ text, theme, reference, maxHeight, maxWidth }: { text: string; theme: Theme; reference?: string; maxHeight: number; maxWidth: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(theme.font.size);
  const [wrap, setWrap] = useState(true);
  const fv = useFontVersion();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fits = (s: number) => {
      el.style.fontSize = `${s}px`;
      return el.scrollHeight <= maxHeight + 1 && el.scrollWidth <= maxWidth + 1;
    };
    const search = () => {
      let lo = 18;
      let hi = theme.font.size;
      if (fits(hi)) return hi;
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      return lo;
    };
    // Prefer keeping each written line on one line (how lyrics are meant to be sung);
    // only allow wrapping when that would make the text too small to read.
    const multiLine = text.includes('\n');
    el.style.whiteSpace = multiLine ? 'pre' : 'pre-wrap';
    let best = search();
    let useWrap = !multiLine;
    if (multiLine && best < theme.font.size * 0.6) {
      el.style.whiteSpace = 'pre-wrap';
      best = search();
      useWrap = true;
    }
    el.style.fontSize = `${best}px`;
    setSize(best);
    setWrap(useWrap);
  }, [text, reference, theme, maxHeight, maxWidth, fv]);
  const refScale = Math.max(0.7, size / theme.font.size);
  const refEl = reference ? (
    <div
      className="slide-ref"
      style={{
        fontSize: theme.ref.size * refScale,
        color: theme.ref.color,
        textTransform: theme.ref.uppercase ? 'uppercase' : 'none',
        textAlign: theme.align,
        fontFamily: `"${theme.font.family}", sans-serif`,
        textShadow: theme.shadow ? '0 2px 10px rgba(0,0,0,.6)' : 'none',
      }}
    >
      {reference}
    </div>
  ) : null;
  return (
    <div ref={ref} style={{ ...textStyle(theme, size), whiteSpace: wrap ? 'pre-wrap' : 'pre', maxWidth, width: '100%' }}>
      {theme.ref.position === 'top' && refEl}
      <div>{text}</div>
      {theme.ref.position === 'below' && refEl}
    </div>
  );
}

function CountdownView({ timer, theme }: { timer: LiveState['timer']; theme: Theme }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);
  const rem = Math.max(0, timerRemaining(timer));
  return (
    <div className="slide-countdown" style={{ color: theme.font.color, fontFamily: `"${theme.font.family}", sans-serif`, textShadow: theme.shadow ? '0 6px 30px rgba(0,0,0,.6)' : 'none' }}>
      {timer.label && <div className="cd-label">{timer.label}</div>}
      <div className="cd-time">{fmtTime(Math.ceil(rem))}</div>
    </div>
  );
}

function VideoEl({ url, loop, muted, playing, seq, fit }: { url: string; loop?: boolean; muted: boolean; playing: boolean; seq: number; fit: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const firstSeq = useRef(seq);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (seq !== firstSeq.current) {
      v.currentTime = 0;
      firstSeq.current = seq;
    }
    if (playing) v.play().catch(() => {});
    else v.pause();
  }, [playing, seq]);
  return <video ref={ref} className="slide-media" src={url} autoPlay={playing} loop={loop} muted={muted} playsInline style={{ objectFit: fit as 'cover' }} />;
}

export interface SlideViewProps {
  slide: Slide | null;
  theme: Theme | null;
  black?: boolean;
  hideText?: boolean;
  timer?: LiveState['timer'];
  still?: boolean;
  muted?: boolean;
  video?: LiveState['video'];
  forceLowerThird?: boolean;
  showFooter?: boolean;
}

/** Renders one slide on a 1920x1080 canvas. Used by thumbnails, preview/live monitors and outputs. */
export function SlideCanvas({ slide, theme, black, hideText, timer, still, muted = true, video, forceLowerThird, showFooter = true }: SlideViewProps) {
  if (!theme) return <div className="slide-root" style={{ background: '#000' }} />;
  const lower = forceLowerThird || theme.layout === 'lowerThird';
  const pad = theme.padding;
  const isMedia = slide?.kind === 'media' && slide.media;
  const hasText = slide && (slide.kind === 'text' || slide.kind === 'scripture') && slide.text;
  // Lower thirds sit on a transparent/keyable background for livestream overlays.
  const bgTheme = forceLowerThird ? { ...theme, bg: { ...theme.bg, type: 'color' as const, color: '#00ff00' } } : theme;
  const boxW = W - pad * 2;
  const boxH = lower ? 330 : H - pad * 2;
  const vJustify = theme.valign === 'top' ? 'flex-start' : theme.valign === 'bottom' ? 'flex-end' : 'center';
  return (
    <div className="slide-root">
      {!isMedia && <Background theme={bgTheme} still={still} muted />}
      {isMedia &&
        (slide!.media!.kind === 'video' ? (
          <VideoEl url={slide!.media!.url} loop={slide!.media!.loop} muted={muted} playing={video?.playing ?? true} seq={video?.seq ?? 0} fit={slide!.media!.fit ?? 'contain'} />
        ) : (
          <div className="slide-media img" style={{ backgroundImage: `url("${slide!.media!.url}")`, backgroundSize: slide!.media!.fit ?? 'contain' }} />
        ))}
      {!hideText && hasText && (
        <div
          className="slide-textbox"
          style={
            lower
              ? { left: pad, right: pad, bottom: 60, height: boxH, justifyContent: 'flex-end' }
              : { left: pad, right: pad, top: pad, bottom: pad, justifyContent: vJustify }
          }
        >
          <div
            className="slide-textpanel"
            style={
              theme.box.enabled
                ? { background: hexA(theme.box.color, theme.box.opacity), borderRadius: theme.box.radius, padding: '28px 48px', alignSelf: 'stretch' }
                : { alignSelf: 'stretch' }
            }
          >
            <FitText text={slide!.text!} theme={theme} reference={slide!.reference} maxHeight={boxH - (theme.box.enabled ? 56 : 0)} maxWidth={boxW - (theme.box.enabled ? 96 : 0)} />
          </div>
        </div>
      )}
      {!hideText && slide?.reference && theme.ref.position === 'corner' && hasText && (
        <div className="slide-ref corner" style={{ color: theme.ref.color, fontSize: theme.ref.size, fontFamily: `"${theme.font.family}", sans-serif` }}>
          {slide.reference}
        </div>
      )}
      {!hideText && slide?.kind === 'countdown' && timer && <CountdownView timer={timer} theme={theme} />}
      {!hideText && showFooter && slide?.footer && !lower && <div className="slide-footer">{slide.footer}</div>}
      {black && <div className="slide-black" />}
    </div>
  );
}

export function SlideView(props: SlideViewProps & { className?: string }) {
  return (
    <Stage16x9 className={props.className}>
      <SlideCanvas {...props} />
    </Stage16x9>
  );
}

export function hexA(hex: string, a: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
