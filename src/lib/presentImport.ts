// Turns PowerPoint files and PDFs into pictures (one per slide) the app can show.
import JSZip from 'jszip';
import { putFile } from './webmedia';
import { uid } from './util';
import type { MediaItem } from '../types';

declare global {
  interface Window {
    spPresent?: {
      pick(): Promise<{ path: string; name: string; ext: string } | null>;
      read(file: string): Promise<Uint8Array>;
      convert(file: string): Promise<{ images?: string[]; pdf?: Uint8Array; none?: boolean; via?: string }>;
      saveBytes(name: string, bytes: Uint8Array): Promise<string>;
      deleteMedia?(url: string): Promise<boolean>;
    };
  }
}

export type ImportResult = { title: string; media: MediaItem[]; via: string } | { title: string; texts: string[]; via: string };

async function renderPdf(bytes: Uint8Array, onProgress?: (done: number, total: number) => void): Promise<Blob[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const out: Blob[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1920 / base.width, 1080 / base.height) * 1.0;
    const vp = page.getViewport({ scale: Math.max(scale, 1) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
    out.push(await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png')));
    onProgress?.(i, doc.numPages);
  }
  return out;
}

/** Slide text from a .pptx file, used when the slides cannot be turned into pictures. */
export async function pptxTexts(bytes: Uint8Array | ArrayBuffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const out: string[] = [];
  for (const n of names) {
    const xml = await zip.files[n].async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const paras = [...doc.getElementsByTagName('a:p')].map((p) => [...p.getElementsByTagName('a:t')].map((t) => t.textContent ?? '').join('')).filter((t) => t.trim());
    out.push(paras.join('\n'));
  }
  return out;
}

async function storeImages(title: string, blobs: Blob[], deck: string): Promise<MediaItem[]> {
  const items: MediaItem[] = [];
  for (let i = 0; i < blobs.length; i++) {
    const id = uid('med_');
    const name = `${title} ${i + 1}`;
    let url: string;
    if (window.spPresent) url = await window.spPresent.saveBytes(`${title}-${i + 1}.png`, new Uint8Array(await blobs[i].arrayBuffer()));
    else {
      await putFile(id, blobs[i]);
      url = URL.createObjectURL(blobs[i]);
    }
    items.push({ id, name, kind: 'image', url, deck });
  }
  return items;
}

/** Windows app: pick a file and convert it. */
export async function importPresentationDesktop(onProgress?: (msg: string) => void): Promise<ImportResult | null> {
  const sp = window.spPresent!;
  const f = await sp.pick();
  if (!f) return null;
  const deck = uid('deck_');
  if (f.ext === 'pdf') {
    const blobs = await renderPdf(await sp.read(f.path), (d, t) => onProgress?.(`Page ${d} of ${t}`));
    return { title: f.name, media: await storeImages(f.name, blobs, deck), via: 'PDF' };
  }
  onProgress?.('Converting slides…');
  const r = await sp.convert(f.path);
  if (r.images) return { title: f.name, media: r.images.map((url, i) => ({ id: uid('med_'), name: `${f.name} ${i + 1}`, kind: 'image' as const, url, deck })), via: r.via ?? 'PowerPoint' };
  if (r.pdf) {
    const blobs = await renderPdf(r.pdf, (d, t) => onProgress?.(`Slide ${d} of ${t}`));
    return { title: f.name, media: await storeImages(f.name, blobs, deck), via: r.via ?? 'LibreOffice' };
  }
  if (f.ext === 'pptx') return { title: f.name, texts: await pptxTexts(await sp.read(f.path)), via: 'text' };
  throw new Error('This file needs PowerPoint or LibreOffice installed to import. Or save it as PDF and import the PDF.');
}

/** Web version: a file the user chose. */
export async function importPresentationFile(file: File, onProgress?: (msg: string) => void): Promise<ImportResult> {
  const title = file.name.replace(/\.[^.]+$/, '');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.pdf$/i.test(file.name)) {
    const blobs = await renderPdf(bytes, (d, t) => onProgress?.(`Page ${d} of ${t}`));
    return { title, media: await storeImages(title, blobs, uid('deck_')), via: 'PDF' };
  }
  if (/\.pptx$/i.test(file.name)) return { title, texts: await pptxTexts(bytes), via: 'text' };
  throw new Error('In the web version, import PDF or .pptx files. For full-picture PowerPoint slides use the desktop app or save as PDF.');
}
