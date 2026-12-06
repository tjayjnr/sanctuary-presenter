import { update, useLib } from '../lib/store';
import { ACCENTS, UI_THEMES } from '../lib/appearance';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';

export function AppearanceDialog({ onClose }: { onClose: () => void }) {
  const lib = useLib();
  const cur = lib.settings.uiTheme || 'system';
  return (
    <Modal title="Appearance" wide onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        Changes the look of this control window only. What the church sees on the projector comes from the slide themes.
      </p>
      <h3>Colour theme</h3>
      <div className="ui-theme-grid">
        {UI_THEMES.map((t) => (
          <button key={t.id} className={`ui-theme-card ${cur === t.id ? 'active' : ''}`} onClick={() => update((d) => void (d.settings.uiTheme = t.id))}>
            <div className="ui-swatch">
              {t.id === 'system' ? (
                <>
                  <div style={{ background: 'linear-gradient(135deg, #13161d 50%, #ffffff 50%)' }} />
                  <div style={{ background: 'linear-gradient(135deg, #0d0f14 50%, #f4f5f8 50%)' }}>
                    <div className="bar" style={{ top: 14, background: t.swatch[3] }} />
                  </div>
                  <div style={{ background: 'linear-gradient(135deg, #1a1e27 50%, #f0f1f5 50%)' }} />
                </>
              ) : (
                <>
                  <div style={{ background: t.swatch[0] }} />
                  <div style={{ background: t.swatch[1] }}>
                    <div className="bar" style={{ top: 14, background: t.swatch[3] }} />
                    <div className="bar" style={{ top: 28, background: t.swatch[2], right: 30 }} />
                  </div>
                  <div style={{ background: t.swatch[2] }} />
                </>
              )}
            </div>
            <div className="ui-theme-name">
              {cur === t.id && <Icon name="check" size={14} />}
              {t.name}
            </div>
          </button>
        ))}
      </div>
      <h3>Accent colour</h3>
      <div className="accent-row">
        {ACCENTS.map((a) => (
          <button
            key={a.id}
            className={`accent-dot ${(lib.settings.uiAccent || '') === a.id ? 'active' : ''}`}
            title={a.name}
            style={{ background: a.color || 'conic-gradient(#7c6cf2, #2f9bff, #2fbf71, #e08a3c, #7c6cf2)' }}
            onClick={() => update((d) => void (d.settings.uiAccent = a.id))}
          >
            {(lib.settings.uiAccent || '') === a.id && <Icon name="check" size={14} />}
          </button>
        ))}
      </div>
      <p className="muted small">Tip: "System" switches between light and dark automatically with your computer's colour mode (Windows: Settings → Personalization → Colors; Mac: System Settings → Appearance).</p>
    </Modal>
  );
}
