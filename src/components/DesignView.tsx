// Draws a design (flier/graphic) at its real pixel size. The editor scales it down to fit.
import { forwardRef } from 'react';
import type { Design, DesignLayer } from '../types';
import { bgCss } from '../lib/designs';

export type MediaLookup = (id: string) => string | undefined;

export function layerStyle(l: DesignLayer): React.CSSProperties {
  return {
    position: 'absolute',
    left: l.x,
    top: l.y,
    width: l.w,
    height: l.h,
    opacity: l.opacity ?? 1,
    transform: l.rotate ? `rotate(${l.rotate}deg)` : undefined,
    display: l.hidden ? 'none' : undefined,
  };
}

export function LayerView({ l, media }: { l: DesignLayer; media: MediaLookup }) {
  if (l.kind === 'text') {
    return (
      <div
        style={{
          ...layerStyle(l),
          fontFamily: `"${l.font}", Inter, sans-serif`,
          fontSize: l.size,
          fontWeight: l.weight,
          fontStyle: l.italic ? 'italic' : undefined,
          textTransform: l.uppercase ? 'uppercase' : undefined,
          letterSpacing: l.spacing ? `${l.spacing / 100}em` : undefined,
          lineHeight: l.lineHeight ?? 1.15,
          color: l.color,
          textAlign: l.align,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          textShadow: l.shadow ? '0 4px 18px rgba(0,0,0,0.55)' : undefined,
        }}
      >
        {l.text}
      </div>
    );
  }
  if (l.kind === 'image') {
    const url = media(l.src);
    return (
      <div style={{ ...layerStyle(l), borderRadius: l.radius ?? 0, overflow: 'hidden' }}>
        {url ? (
          <img src={url} alt="" draggable={false} crossOrigin="anonymous" style={{ width: '100%', height: '100%', objectFit: l.fit, display: 'block' }} />
        ) : (
          <div className="design-missing">Picture missing</div>
        )}
      </div>
    );
  }
  if (l.shape === 'line') {
    return <div style={{ ...layerStyle(l), height: Math.max(1, l.strokeWidth ?? l.h), background: l.stroke || l.fill }} />;
  }
  return (
    <div
      style={{
        ...layerStyle(l),
        background: l.fill,
        border: l.stroke && l.strokeWidth ? `${l.strokeWidth}px solid ${l.stroke}` : undefined,
        borderRadius: l.shape === 'ellipse' ? '50%' : (l.radius ?? 0),
        boxSizing: 'border-box',
      }}
    />
  );
}

/** The design at full size. Pass `scale` to shrink it for previews. */
export const DesignView = forwardRef<HTMLDivElement, { d: Design; media: MediaLookup; scale?: number; children?: React.ReactNode }>(function DesignView(
  { d, media, scale = 1, children },
  ref,
) {
  const bgUrl = d.bg.type === 'image' && d.bg.mediaId ? media(d.bg.mediaId) : undefined;
  return (
    <div style={{ width: d.w * scale, height: d.h * scale, position: 'relative', overflow: 'hidden', flex: 'none' }}>
      <div ref={ref} className="design-root" style={{ width: d.w, height: d.h, position: 'absolute', left: 0, top: 0, transform: `scale(${scale})`, transformOrigin: '0 0', overflow: 'hidden', ...bgCss(d.bg, bgUrl) }}>
        {bgUrl && (d.bg.dim ?? 0) > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${d.bg.dim})` }} />}
        {d.layers.map((l) => (
          <LayerView key={l.id} l={l} media={media} />
        ))}
        {children}
      </div>
    </div>
  );
});
