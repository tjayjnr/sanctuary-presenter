import type { TextStyle } from '../types';
import { FONTS } from '../lib/themes';
import { Icon } from '../components/Icon';

/** Font, size, bold, italic, underline, colour and alignment for one item's text. */
export function TextStyleBar({ value, onChange, compact }: { value: TextStyle | undefined; onChange: (s: TextStyle | undefined) => void; compact?: boolean }) {
  const st = value ?? {};
  const set = (p: Partial<TextStyle>) => onChange({ ...st, ...p });
  const scale = st.scale ?? 1;
  const changed = Object.keys(st).length > 0;
  return (
    <div className={`textbar ${compact ? 'compact' : ''}`}>
      <select value={st.family ?? ''} onChange={(e) => set({ family: e.target.value || undefined })} title="Font">
        <option value="">Theme font</option>
        {FONTS.map((f) => (
          <option key={f} value={f} style={{ fontFamily: f }}>
            {f}
          </option>
        ))}
      </select>
      <div className="textbar-group">
        <button className="tb" title="Smaller text" onClick={() => set({ scale: Math.max(0.4, +(scale - 0.1).toFixed(2)) })}>
          A<small>−</small>
        </button>
        <span className="tb-val" title="Text size">{Math.round(scale * 100)}%</span>
        <button className="tb" title="Bigger text" onClick={() => set({ scale: Math.min(2, +(scale + 0.1).toFixed(2)) })}>
          A<small>+</small>
        </button>
      </div>
      <div className="textbar-group">
        <button className={`tb ${st.bold ? 'on' : ''}`} title="Bold" onClick={() => set({ bold: st.bold ? undefined : true })} style={{ fontWeight: 800 }}>
          B
        </button>
        <button className={`tb ${st.italic ? 'on' : ''}`} title="Italic" onClick={() => set({ italic: st.italic ? undefined : true })} style={{ fontStyle: 'italic', fontFamily: 'Georgia, serif' }}>
          I
        </button>
        <button className={`tb ${st.underline ? 'on' : ''}`} title="Underline" onClick={() => set({ underline: st.underline ? undefined : true })} style={{ textDecoration: 'underline' }}>
          U
        </button>
        <button className={`tb ${st.uppercase ? 'on' : ''}`} title="All capitals" onClick={() => set({ uppercase: st.uppercase ? undefined : true })}>
          AA
        </button>
      </div>
      <div className="textbar-group">
        {(['left', 'center', 'right'] as const).map((a) => (
          <button key={a} className={`tb ${st.align === a ? 'on' : ''}`} title={`Align ${a}`} onClick={() => set({ align: st.align === a ? undefined : a })}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              {a === 'left' && <path d="M3 6h18M3 12h11M3 18h15" />}
              {a === 'center' && <path d="M3 6h18M7 12h10M5 18h14" />}
              {a === 'right' && <path d="M3 6h18M10 12h11M6 18h15" />}
            </svg>
          </button>
        ))}
      </div>
      <label className="tb tb-color" title="Text colour">
        <span style={{ background: st.color || 'linear-gradient(135deg,#fff 50%,#888 50%)' }} />
        <input type="color" value={st.color || '#ffffff'} onChange={(e) => set({ color: e.target.value })} />
      </label>
      {changed && (
        <button className="tb" title="Back to the theme's text style" onClick={() => onChange(undefined)}>
          <Icon name="restart" size={13} />
        </button>
      )}
    </div>
  );
}
