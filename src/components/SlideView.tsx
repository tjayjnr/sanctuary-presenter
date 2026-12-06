import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Branding, Captions, GivingInfo, LiveState, ScreenAlert, Slide, Theme, TriviaSlide } from '../types';
import { captionTail } from '../lib/captions';
import QRCode from 'qrcode';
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

  const particles = useMemo(() => {
    const r = rand(23);
    return Array.from({ length: 40 }, () => ({ left: r() * 100, size: 3 + r() * 9, delay: -r() * 20, dur: 9 + r() * 14, drift: (r() - 0.5) * 240, o: 0.35 + r() * 0.6 }));
  }, []);
  const clouds = useMemo(() => {
    const r = rand(5);
    return Array.from({ length: 9 }, () => ({ top: r() * 80, w: 700 + r() * 900, delay: -r() * 90, dur: 70 + r() * 60, o: 0.25 + r() * 0.35 }));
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
  if (b.type === 'camera') {
    style = { background: '#000' };
    inner = still ? <CameraPlaceholder label={b.deviceLabel ?? 'Camera'} /> : <CameraFeed deviceId={b.deviceId ?? ''} className="bg-media" />;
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
    if (m === 'embers' || m === 'snow')
      inner = (
        <>
          {m === 'embers' && <div className="mo-emberglow" />}
          {particles.map((p, i) => (
            <div
              key={i}
              className={m === 'embers' ? 'mo-ember' : 'mo-flake'}
              style={
                {
                  left: `${p.left}%`,
                  width: m === 'snow' ? p.size * 1.4 : p.size,
                  height: m === 'snow' ? p.size * 1.4 : p.size,
                  opacity: p.o,
                  animationDelay: `${p.delay}s`,
                  animationDuration: `${m === 'snow' ? p.dur * 1.6 : p.dur}s`,
                  '--drift': `${p.drift}px`,
                } as CSSProperties
              }
            />
          ))}
        </>
      );
    if (m === 'flow') inner = <div className="mo-flow" />;
    if (m === 'clouds')
      inner = (
        <>
          <div className="mo-sky" />
          {clouds.map((c, i) => (
            <div key={i} className="mo-cloud" style={{ top: `${c.top}%`, width: c.w, height: c.w * 0.38, opacity: c.o, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }} />
          ))}
        </>
      );
    if (m === 'ribbons')
      inner = (
        <>
          <div className="mo-ribbon r1" />
          <div className="mo-ribbon r2" />
          <div className="mo-ribbon r3" />
        </>
      );
    if (m === 'grid')
      inner = (
        <>
          <div className="mo-horizon" />
          <div className="mo-grid" />
        </>
      );
    if (m === 'leaks')
      inner = (
        <>
          <div className="mo-leak l1" />
          <div className="mo-leak l2" />
          <div className="mo-leak l3" />
        </>
      );
    if (m === 'cross')
      inner = (
        <>
          <div className="mo-rays soft" />
          <div className="mo-crossglow" />
          <div className="mo-cross" />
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
    textDecoration: f.underline ? 'underline' : 'none',
    textUnderlineOffset: '0.12em',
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
function FitText({ text, red, theme, reference, maxHeight, maxWidth }: { text: string; red?: [number, number][]; theme: Theme; reference?: string; maxHeight: number; maxWidth: number }) {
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
      <div>{red?.length ? renderRed(text, red, theme.font.color) : renderInline(text)}</div>
      {theme.ref.position === 'below' && refEl}
    </div>
  );
}

/** Red for the words of Jesus: bright on dark themes, deep red on light ones. */
export function redFor(textColor: string) {
  const h = textColor.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 110 ? '#b3141b' : '#ff4a4f';
}

function renderRed(text: string, ranges: [number, number][], textColor: string) {
  const color = redFor(textColor);
  const out: React.ReactNode[] = [];
  let at = 0;
  [...ranges].sort((a, b) => a[0] - b[0]).forEach(([a, b], i) => {
    if (a > at) out.push(text.slice(at, a));
    out.push(
      <span key={i} style={{ color }}>
        {text.slice(Math.max(a, at), b)}
      </span>,
    );
    at = Math.max(at, b);
  });
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Light formatting inside slide text: **bold**, *italic* and __underline__. */
export function renderInline(text: string): React.ReactNode {
  if (!/[*_]{1,2}/.test(text)) return text;
  const parts = text.split(/(\*\*[^*\n]+?\*\*|__[^_\n]+?__|\*[^*\n]+?\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith('__') && p.endsWith('__') && p.length > 4) return <u key={i}>{p.slice(2, -2)}</u>;
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    return p;
  });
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
  /** Church logo settings; drawn on slides that ask for it. */
  branding?: Branding | null;
  /** Show the words of Jesus in red. */
  redLetter?: boolean;
  alert?: ScreenAlert | null;
  /** Livestream overlay: no background, pictures or video, only text (keyed over the stream). */
  transparent?: boolean;
  /** Live captions to draw over the slide. */
  captions?: Captions | null;
}

/** Renders one slide on a 1920x1080 canvas. Used by thumbnails, preview/live monitors and outputs. */
export function SlideCanvas({ slide, theme, black, hideText, timer, still, muted = true, video, forceLowerThird, showFooter = true, branding, redLetter, alert, transparent, captions }: SlideViewProps) {
  if (!theme) return <div className="slide-root" style={{ background: '#000' }} />;
  const lower = forceLowerThird || theme.layout === 'lowerThird';
  const pad = theme.padding;
  if (transparent && (slide?.kind === 'media' || slide?.kind === 'camera')) slide = null;
  const isMedia = (slide?.kind === 'media' && slide.media) || slide?.kind === 'camera';
  const hasText = slide && (slide.kind === 'text' || slide.kind === 'scripture') && slide.text;
  // Lower thirds sit on a transparent/keyable background for livestream overlays.
  const bgTheme = forceLowerThird ? { ...theme, bg: { ...theme.bg, type: 'color' as const, color: '#00ff00' } } : theme;
  const showLogo = !!(branding && slide?.logo && !hideText && (branding.logoUrl || branding.churchName));
  // Keep text clear of the logo strip at the bottom of the screen.
  const logoSpace = showLogo ? (branding!.style === 'bar' ? branding!.size + 40 : branding!.size + 30) : 0;
  const bottomPad = Math.max(pad, logoSpace + 20);
  const boxW = W - pad * 2;
  const boxH = lower ? 330 : H - pad - (showLogo ? bottomPad : pad);
  const vJustify = theme.valign === 'top' ? 'flex-start' : theme.valign === 'bottom' ? 'flex-end' : 'center';
  return (
    <div className="slide-root" style={transparent ? { background: 'transparent' } : undefined}>
      {!isMedia && !transparent && <Background theme={bgTheme} still={still} muted />}
      {slide?.kind === 'camera' && slide.camera && (still ? <CameraPlaceholder label={slide.camera.label} /> : <CameraFeed deviceId={slide.camera.deviceId} className="slide-media" />)}
      {isMedia &&
        slide?.kind === 'media' &&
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
              ? { left: pad, right: pad, bottom: 60 + logoSpace, height: boxH, justifyContent: 'flex-end' }
              : { left: pad, right: pad, top: pad, bottom: showLogo ? bottomPad : pad, justifyContent: vJustify }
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
            <FitText text={slide!.text!} red={redLetter ? slide!.red : undefined} theme={theme} reference={slide!.reference} maxHeight={boxH - (theme.box.enabled ? 56 : 0)} maxWidth={boxW - (theme.box.enabled ? 96 : 0)} />
          </div>
        </div>
      )}
      {!hideText && slide?.reference && theme.ref.position === 'corner' && hasText && (
        <div className="slide-ref corner" style={{ color: theme.ref.color, fontSize: theme.ref.size, fontFamily: `"${theme.font.family}", sans-serif` }}>
          {slide.reference}
        </div>
      )}
      {!hideText && slide?.kind === 'countdown' && timer && <CountdownView timer={timer} theme={theme} />}
      {!hideText && slide?.kind === 'trivia' && slide.trivia && <TriviaView t={slide.trivia} theme={theme} bottom={showLogo ? bottomPad : 70} />}
      {!hideText && slide?.kind === 'giving' && slide.giving && <GivingView info={slide.giving} theme={theme} bottom={showLogo ? bottomPad : 80} />}
      {!hideText && showFooter && slide?.footer && !lower && <div className="slide-footer">{slide.footer}</div>}
      {showLogo && <LogoBug b={branding!} />}
      {black && <div className="slide-black" />}
      {captions && <CaptionBar c={captions} />}
      {alert?.text && <AlertOverlay a={alert} />}
    </div>
  );
}

function CaptionBar({ c }: { c: Captions }) {
  const max = Math.round(150 * (46 / c.size));
  const orig = c.show !== 'translation' ? captionTail(c.original, c.show === 'both' ? Math.round(max * 0.6) : max) : '';
  const tr = c.show !== 'original' ? captionTail(c.translated, c.show === 'both' ? Math.round(max * 0.6) : max) : '';
  if (!orig && !tr) return null;
  return (
    <div className={`caption-bar ${c.position}`} style={{ fontSize: c.size }}>
      {orig && <div>{orig}</div>}
      {tr && <div className="caption-tr">{tr}</div>}
    </div>
  );
}

function AlertOverlay({ a }: { a: ScreenAlert }) {
  if (a.style === 'full')
    return (
      <div className={`alert-full ${a.tone}`}>
        <div>{a.text}</div>
      </div>
    );
  if (a.style === 'ticker')
    return (
      <div className={`alert-ticker ${a.tone}`}>
        <div className="alert-ticker-run" style={{ animationDuration: `${Math.max(14, a.text.length * 0.28)}s` }}>
          {a.text}
        </div>
      </div>
    );
  return <div className={`alert-banner ${a.tone}`}>{a.text}</div>;
}

/** Live picture from a camera or capture card. Each window opens the camera itself. */
export function CameraFeed({ deviceId, className }: { deviceId: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    navigator.mediaDevices
      ?.getUserMedia({ audio: false, video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (ref.current) ref.current.srcObject = s;
      })
      .catch((e) => setErr(e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'Camera not found' : 'Camera blocked or busy'));
    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);
  if (err) return <div className="camera-ph">{err}</div>;
  return <video ref={ref} className={className} autoPlay muted playsInline style={{ objectFit: 'cover' }} />;
}

function CameraPlaceholder({ label }: { label: string }) {
  return (
    <div className="camera-ph">
      <svg width="140" height="140" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M23 7l-7 5 7 5V7zM1 5h15v14H1z" />
      </svg>
      <span>{label}</span>
    </div>
  );
}

function LogoBug({ b }: { b: Branding }) {
  const side = b.position === 'left' ? { left: 60 } : b.position === 'right' ? { right: 60 } : { left: '50%', transform: 'translateX(-50%)' };
  if (b.style === 'bar')
    return (
      <div className={`logo-bar pos-${b.position}`} style={{ opacity: b.opacity, height: b.size + 20 }}>
        {b.logoUrl && <img src={b.logoUrl} alt="" style={{ height: b.size }} />}
        {b.churchName && <span style={{ fontSize: Math.max(28, b.size * 0.36) }}>{b.churchName}</span>}
      </div>
    );
  return b.logoUrl ? (
    <img className="logo-bug" src={b.logoUrl} alt="" style={{ ...side, bottom: 30, height: b.size, opacity: b.opacity }} />
  ) : (
    <div className="logo-bug name" style={{ ...side, bottom: 30, fontSize: Math.max(26, b.size * 0.34), opacity: b.opacity }}>
      {b.churchName}
    </div>
  );
}

const qrCache = new Map<string, string>();
function useQr(text?: string) {
  const [url, setUrl] = useState(() => (text ? qrCache.get(text) ?? '' : ''));
  useEffect(() => {
    if (!text) return setUrl('');
    const hit = qrCache.get(text);
    if (hit) return setUrl(hit);
    let alive = true;
    QRCode.toDataURL(text, { margin: 1, width: 360, errorCorrectionLevel: 'M' })
      .then((u) => {
        qrCache.set(text, u);
        if (alive) setUrl(u);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [text]);
  return url;
}

function GivingCard({ m, theme }: { m: GivingInfo['methods'][number]; theme: Theme }) {
  const qr = useQr(m.qr?.trim() || undefined);
  return (
    <div className="giving-card" style={{ background: hexA(theme.box.enabled ? theme.box.color : '#000000', 0.42) }}>
      <div className="giving-label" style={{ color: theme.ref.color }}>
        {m.label}
      </div>
      <div className="giving-body">
        <div className="giving-detail">{m.detail}</div>
        {qr && <img className="giving-qr" src={qr} alt="" />}
      </div>
    </div>
  );
}

function TriviaView({ t, theme, bottom }: { t: TriviaSlide; theme: Theme; bottom: number }) {
  const f = theme.font;
  const letters = 'ABCDEF';
  const qSize = t.q.length > 110 ? 76 : t.q.length > 70 ? 88 : 100;
  return (
    <div className="trivia" style={{ bottom, color: f.color, fontFamily: `"${f.family}", "Segoe UI", sans-serif`, textShadow: theme.shadow ? '0 3px 16px rgba(0,0,0,.55)' : 'none' }}>
      <div className="trivia-top">
        <span className="trivia-tag" style={{ background: hexA(theme.ref.color, 0.22), color: theme.ref.color }}>
          {t.category}
        </span>
        <span className="trivia-count">
          Question {t.n} of {t.total}
        </span>
      </div>
      <div className="trivia-q" style={{ fontSize: qSize, fontWeight: f.weight, fontStyle: f.italic ? 'italic' : 'normal' }}>
        {t.q}
      </div>
      {t.choices.length > 0 ? (
        <div className="trivia-choices">
          {t.choices.map((c, i) => {
            const right = c === t.answer;
            return (
              <div key={i} className={`trivia-choice ${t.reveal ? (right ? 'right' : 'wrong') : ''}`}>
                <span className="trivia-letter" style={{ background: t.reveal && right ? '#22c55e' : hexA(theme.ref.color, 0.9) }}>
                  {t.reveal && right ? '✓' : letters[i]}
                </span>
                <span>{c}</span>
              </div>
            );
          })}
        </div>
      ) : (
        t.reveal && <div className="trivia-answer">{t.answer}</div>
      )}
      {t.reveal && t.ref && (
        <div className="trivia-ref" style={{ color: theme.ref.color }}>
          {t.ref}
        </div>
      )}
    </div>
  );
}

function GivingView({ info, theme, bottom }: { info: GivingInfo; theme: Theme; bottom: number }) {
  const f = theme.font;
  const cols = Math.min(3, Math.max(1, info.methods.length));
  return (
    <div
      className="giving"
      style={{
        bottom,
        color: f.color,
        fontFamily: `"${f.family}", "Segoe UI", sans-serif`,
        textShadow: theme.shadow ? '0 3px 16px rgba(0,0,0,.55)' : 'none',
      }}
    >
      <div className="giving-title" style={{ fontWeight: f.weight, textTransform: f.uppercase ? 'uppercase' : 'none', letterSpacing: f.letterSpacing }}>
        {info.title}
      </div>
      {info.subtitle && <div className="giving-sub">{info.subtitle}</div>}
      <div className="giving-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {info.methods.map((m) => (
          <GivingCard key={m.id} m={m} theme={theme} />
        ))}
      </div>
      {info.footer && <div className="giving-foot">{info.footer}</div>}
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
