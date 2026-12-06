// Draws a flier from the assistant's design onto a canvas, so it can be saved as a picture,
// shown on screen, or posted on social media. Five layouts share the same text blocks.
import type { FlierSpec } from './tasks';

export const FLIER_SIZES = [
  { id: 'screen', name: '16:9 Screen', w: 1920, h: 1080, imageSize: '1536x1024' },
  { id: 'square', name: '1:1 Post', w: 1080, h: 1080, imageSize: '1024x1024' },
  { id: 'portrait', name: '4:5 Post', w: 1080, h: 1350, imageSize: '1024x1536' },
  { id: 'story', name: '9:16 Story', w: 1080, h: 1920, imageSize: '1024x1536' },
] as const;
export type FlierSizeId = (typeof FLIER_SIZES)[number]['id'];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Could not load the background picture'));
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    if (line) out.push(line);
  }
  return out;
}

/** Largest font size (<= max) at which `text` fits in maxLines lines of maxW. */
function fitSize(ctx: CanvasRenderingContext2D, text: string, font: (s: number) => string, maxW: number, max: number, maxLines: number) {
  let s = max;
  while (s > 18) {
    ctx.font = font(s);
    if (wrap(ctx, text, maxW).length <= maxLines) return s;
    s -= 4;
  }
  return s;
}

export async function renderFlier(spec: FlierSpec, sizeId: FlierSizeId, background?: string | null): Promise<HTMLCanvasElement> {
  const size = FLIER_SIZES.find((s) => s.id === sizeId) ?? FLIER_SIZES[0];
  const { w: W, h: H } = size;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const { colors, style } = spec;
  const headFamily = `"${spec.font}", "Montserrat", sans-serif`;
  const bodyFamily = style === 'elegant' ? '"Lora", Georgia, serif' : '"Inter", "Segoe UI", sans-serif';
  const upper = style === 'bold' || style === 'modern';
  const headWeight = style === 'elegant' ? 600 : style === 'minimal' ? 600 : 800;
  await Promise.all([
    document.fonts.load(`${headWeight} 40px ${headFamily}`),
    document.fonts.load(`500 40px ${bodyFamily}`),
    document.fonts.load(`700 40px ${bodyFamily}`),
  ]).catch(() => {});

  // Background: gradient, then optional picture with a darkening layer for readability.
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, colors.background1);
  g.addColorStop(1, colors.background2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (background) {
    const img = await loadImage(background);
    const scale = Math.max(W / img.width, H / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
    const shade = ctx.createLinearGradient(0, 0, style === 'modern' ? W : 0, style === 'modern' ? 0 : H);
    shade.addColorStop(0, hexA(colors.background1, style === 'minimal' ? 0.55 : 0.82));
    shade.addColorStop(1, hexA(colors.background2, style === 'minimal' ? 0.25 : 0.45));
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  } else {
    // Soft light shapes so a plain background still looks designed.
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(W * 0.85, H * 0.15, Math.min(W, H) * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.08;
    ctx.beginPath();
    ctx.arc(W * 0.1, H * 0.95, Math.min(W, H) * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  const pad = Math.round(Math.min(W, H) * 0.08);
  const centered = style !== 'modern';
  const textW = style === 'modern' && W > H ? W * 0.62 : W - pad * 2;
  const x = centered ? W / 2 : pad;
  ctx.textAlign = centered ? 'center' : 'left';
  ctx.textBaseline = 'top';
  // Landscape screens are viewed from further away, so supporting text is drawn a little larger.
  const unit = (Math.min(W, H) / 1080) * (W > H ? 1.3 : 1.1);

  // Measure blocks first so the whole group can be centred vertically. If the text is too tall
  // for the canvas, everything is laid out again a little smaller until it fits.
  type Block = { lines: string[]; font: string; color: string; lh: number; gapAfter: number; letter?: number };
  const headline = upper ? spec.headline.toUpperCase() : spec.headline;
  const headFont = (s: number) => `${spec.style === 'elegant' ? 'italic ' : ''}${headWeight} ${s}px ${headFamily}`;
  const layout = (k: number) => {
    const u = unit * k;
    const blocks: Block[] = [];
    const headMax = (style === 'bold' ? 190 : style === 'minimal' ? 120 : 150) * u * (W > H ? 1.1 : 1);
    const hs = fitSize(ctx, headline, headFont, textW, headMax, style === 'bold' ? 3 : 2);
    if (spec.subheadline) {
      ctx.font = `600 ${Math.round(30 * u)}px ${bodyFamily}`;
      blocks.push({ lines: wrap(ctx, spec.subheadline.toUpperCase(), textW), font: ctx.font, color: colors.accent, lh: 40 * u, gapAfter: 22 * u, letter: 3 });
    }
    ctx.font = headFont(hs);
    blocks.push({ lines: wrap(ctx, headline, textW), font: headFont(hs), color: colors.text, lh: hs * 1.02, gapAfter: 34 * u });
    const when = [spec.date, spec.time].filter(Boolean).join('  •  ');
    if (when) {
      ctx.font = `700 ${Math.round(44 * u)}px ${bodyFamily}`;
      blocks.push({ lines: wrap(ctx, when, textW), font: ctx.font, color: colors.accent, lh: 56 * u, gapAfter: 10 * u });
    }
    if (spec.location) {
      ctx.font = `500 ${Math.round(34 * u)}px ${bodyFamily}`;
      blocks.push({ lines: wrap(ctx, spec.location, textW), font: ctx.font, color: colors.text, lh: 44 * u, gapAfter: 26 * u });
    }
    if (spec.details.length) {
      ctx.font = `400 ${Math.round(30 * u)}px ${bodyFamily}`;
      const lines = spec.details.flatMap((d) => wrap(ctx, d, textW));
      blocks.push({ lines, font: ctx.font, color: hexA(colors.text, 0.88), lh: 42 * u, gapAfter: 26 * u });
    }
    const total = blocks.reduce((a, b) => a + b.lines.length * b.lh + b.gapAfter, 0);
    const ctaH = spec.callToAction ? 90 * u : 0;
    return { blocks, total, ctaH, u };
  };
  let k = 1;
  let L = layout(k);
  while (L.total + L.ctaH > H - pad * (style === 'minimal' ? 2.4 : 2) && k > 0.5) {
    k -= 0.06;
    L = layout(k);
  }
  const { blocks, total, ctaH } = L;
  const cu = L.u;
  let y = style === 'minimal' ? pad * 1.4 : Math.max(pad, (H - total - ctaH) / 2);

  if (style === 'modern') {
    ctx.fillStyle = colors.accent;
    ctx.fillRect(pad - 34 * cu, y, 12 * cu, total - 26 * cu);
  }
  if (style === 'elegant') {
    ctx.strokeStyle = hexA(colors.accent, 0.8);
    ctx.lineWidth = 2;
    ctx.strokeRect(pad / 2, pad / 2, W - pad, H - pad);
  }

  for (const b of blocks) {
    ctx.font = b.font;
    ctx.fillStyle = b.color;
    if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${b.letter ?? 0}px`;
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = background ? 18 : 0;
    for (const line of b.lines) {
      ctx.fillText(line, x, y);
      y += b.lh;
    }
    y += b.gapAfter;
  }
  ctx.shadowBlur = 0;
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';

  if (spec.callToAction) {
    ctx.font = `700 ${Math.round(30 * cu)}px ${bodyFamily}`;
    const tw = ctx.measureText(spec.callToAction).width + 56 * cu;
    const bh = 64 * cu;
    const bx = centered ? W / 2 - tw / 2 : pad;
    const by = style === 'minimal' ? H - pad - bh : Math.min(y + 10 * cu, H - pad - bh);
    ctx.fillStyle = colors.accent;
    roundRect(ctx, bx, by, tw, bh, bh / 2);
    ctx.fill();
    ctx.fillStyle = readableOn(colors.accent);
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.callToAction, centered ? W / 2 : bx + 28 * cu, by + bh / 2 + 1);
  }
  return c;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rgb(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hexA(hex: string, a: number) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function readableOn(hex: string) {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff';
}
