// What goes into a service archive, and sending it to a folder or Google Drive.
import type { Library, Service } from '../types';
import { itemTitle } from '../control/itemSlides';
import { niceDate, niceTime, rolesFor } from './planning';

export interface ArchiveFile {
  name: string;
  mime: string;
  text: string;
}

declare global {
  interface Window {
    spArchive?: {
      status(): Promise<ArchiveStatus>;
      pickFolder(): Promise<ArchiveStatus>;
      clearFolder(): Promise<ArchiveStatus>;
      openFolder(): Promise<void>;
      writeFolder(name: string, files: ArchiveFile[]): Promise<string>;
      driveLogin(clientId: string, secret: string): Promise<ArchiveStatus>;
      driveLogout(): Promise<ArchiveStatus>;
      driveUpload(name: string, files: ArchiveFile[]): Promise<string>;
    };
  }
}
export interface ArchiveStatus {
  dir: string;
  drive: { clientId: string; connected: boolean; email: string };
  secure: boolean;
}

export const archiveFolderName = (s: Service) => `${s.date} ${s.name}`;

const KIND: Record<string, string> = { song: 'Song', scripture: 'Scripture', media: 'Media', countdown: 'Countdown', slides: 'Slides', giving: 'Giving', trivia: 'Trivia', camera: 'Camera', deck: 'Presentation', header: '' };

export function buildArchive(s: Service, lib: Library): ArchiveFile[] {
  const files: ArchiveFile[] = [];
  const when = `${niceDate(s.date)}${s.time ? `, ${niceTime(s.time)}` : ''}`;
  // Order of service
  const order: string[] = [`${s.name}`, when, ''];
  let n = 0;
  for (const it of s.items) {
    if (it.type === 'header') order.push('', `== ${it.title} ==`);
    else order.push(`${++n}. ${itemTitle(it, lib)}${KIND[it.type] ? `  (${KIND[it.type]})` : ''}${it.notes ? `\n   Note: ${it.notes}` : ''}`);
  }
  files.push({ name: 'Order of service.txt', mime: 'text/plain', text: order.join('\n') + '\n' });

  // Songs with lyrics and credits
  const songs = s.items.flatMap((it) => (it.type === 'song' ? [lib.songs.find((x) => x.id === it.songId)] : [])).filter((x): x is NonNullable<typeof x> => !!x);
  if (songs.length) {
    const t = songs
      .map((so) => [so.title, [so.author, so.copyright, so.ccli ? `CCLI ${so.ccli}` : '', so.key ? `Key ${so.key}` : ''].filter(Boolean).join(' · '), '', so.text.trim()].join('\n'))
      .join('\n\n------------------------------\n\n');
    files.push({ name: 'Songs.txt', mime: 'text/plain', text: t + '\n' });
  }

  // Scripture references
  const refs = s.items.filter((it) => it.type === 'scripture').map((it) => itemTitle(it, lib));
  if (refs.length) files.push({ name: 'Scriptures.txt', mime: 'text/plain', text: refs.join('\n') + '\n' });

  // Sermon
  if (s.sermon && (s.sermon.title || s.sermon.notes.trim())) {
    files.push({ name: 'Sermon notes.txt', mime: 'text/plain', text: [s.sermon.title, s.sermon.speaker ? `Speaker: ${s.sermon.speaker}` : '', '', s.sermon.notes.replace(/^\s*---\s*$/gm, '')].filter((x, i) => x || i > 1).join('\n') + '\n' });
  }

  // Team
  const people = lib.team?.people ?? [];
  if (s.team?.length) {
    const lines = s.team.map((a) => `${a.role}: ${people.find((p) => p.id === a.personId)?.name ?? 'nobody'}${a.personId ? ` (${a.status})` : ''}`);
    const serving = people.filter((p) => rolesFor(s, p.id).length).map((p) => p.name);
    files.push({ name: 'Team.txt', mime: 'text/plain', text: [...lines, '', `Serving: ${serving.join(', ')}`, s.planNotes ? `\nNotes: ${s.planNotes}` : ''].join('\n') + '\n' });
  }

  // Re-importable copy
  files.push({ name: 'service.json', mime: 'application/json', text: JSON.stringify({ app: 'Sanctuary Presenter', service: s, songs }, null, 2) });
  return files;
}

/** Send one service to the archive. Returns where it went. */
export async function archiveService(s: Service, lib: Library, mode: 'folder' | 'drive'): Promise<string> {
  const files = buildArchive(s, lib);
  const name = archiveFolderName(s);
  const sp = window.spArchive;
  if (!sp) {
    // Web version: download a zip.
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const f = zip.folder(name)!;
    for (const x of files) f.file(x.name, x.text);
    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.zip`;
    a.click();
    return 'Downloads';
  }
  return mode === 'drive' ? sp.driveUpload(name, files) : sp.writeFolder(name, files);
}

/** Past services that have not been archived yet (oldest first). */
export function servicesToArchive(lib: Library, today: string) {
  const done = lib.archive?.done ?? {};
  return lib.services.filter((s) => s.date < today && !done[s.id] && s.items.length > 0).sort((a, b) => a.date.localeCompare(b.date));
}
