import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/playfair-display/500.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/500.css';
import '@fontsource/lora/600.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import '@fontsource/bebas-neue/400.css';
import './styles.css';
import { initStore } from './lib/store';
import { ControlApp } from './control/ControlApp';
import { OutputApp, StageApp } from './output/OutputApp';
import { BandApp } from './band/BandApp';

function Root() {
  const route = location.hash.replace(/^#\/?/, '').split('?')[0] || 'control';
  const [ready, setReady] = useState(route !== 'control');
  useEffect(() => {
    if (route === 'control') initStore().then(() => setReady(true));
  }, [route]);
  if (route === 'output') return <OutputApp />;
  if (route === 'stage') return <StageApp />;
  if (route === 'band') return <BandApp />;
  if (!ready) return <div className="loading">Loading…</div>;
  return <ControlApp />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
