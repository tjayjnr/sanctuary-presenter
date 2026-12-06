import { update } from '../lib/store';
import { uid } from '../lib/util';
import { putFile } from '../lib/webmedia';

/** Save a picture (data: URL) into the media library. Returns the new media id. */
export async function saveImageToMedia(name: string, dataUrl: string): Promise<string> {
  const id = uid('med_');
  let url: string;
  if (window.spAI) url = await window.spAI.saveImage(name, dataUrl);
  else {
    const blob = await (await fetch(dataUrl)).blob();
    await putFile(id, blob);
    url = URL.createObjectURL(blob);
  }
  update((d) => void d.media.push({ id, name, kind: 'image', url }));
  return id;
}
