// Microphone listening for verse detection.
// Windows app: records short clips and transcribes them with the church's OpenAI key (main process).
// Web version in Chrome/Edge: uses the browser's built-in speech recognition.

declare global {
  interface Window {
    spSpeech?: {
      available(): Promise<boolean>;
      transcribe(bytes: Uint8Array, mime: string, context: string): Promise<string>;
    };
    webkitSpeechRecognition?: new () => SpeechRec;
    SpeechRecognition?: new () => SpeechRec;
  }
}
interface SpeechRec {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export interface Listener {
  stop(): void;
}

export interface ListenOptions {
  deviceId?: string;
  lang?: string;
  /** Called with each new piece of finished text. */
  onText(text: string): void;
  /** Called with words still being heard (browser only). */
  onInterim?(text: string): void;
  onError(msg: string): void;
  onLevel?(level: number): void;
}

export async function listenSupported(): Promise<'cloud' | 'browser' | null> {
  if (window.spSpeech) return (await window.spSpeech.available()) ? 'cloud' : null;
  return window.SpeechRecognition || window.webkitSpeechRecognition ? 'browser' : null;
}

export async function startListening(o: ListenOptions): Promise<Listener> {
  if (window.spSpeech) return cloudListen(o);
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) throw new Error('Speech recognition is not available in this browser. Use Chrome or Edge, or the Windows app.');
  let stopped = false;
  const rec = new Rec();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = o.lang || 'en-US';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) o.onText(r[0].transcript);
      else interim += r[0].transcript;
    }
    o.onInterim?.(interim);
  };
  rec.onerror = (e) => e.error !== 'no-speech' && e.error !== 'aborted' && o.onError(`Microphone: ${e.error}`);
  rec.onend = () => !stopped && rec.start(); // keep going through pauses
  rec.start();
  return {
    stop() {
      stopped = true;
      rec.stop();
    },
  };
}

async function cloudListen(o: ListenOptions): Promise<Listener> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: o.deviceId ? { deviceId: { exact: o.deviceId } } : true });
  const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  let stopped = false;
  let context = '';
  // Level meter so the operator can see the mic is working.
  const ctx = new AudioContext();
  const an = ctx.createAnalyser();
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize);
  let loud = 0;
  const meter = setInterval(() => {
    an.getByteTimeDomainData(buf);
    let peak = 0;
    for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
    const level = peak / 128;
    if (level > 0.06) loud++;
    o.onLevel?.(level);
  }, 100);

  const clip = () => {
    if (stopped) return;
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const parts: Blob[] = [];
    loud = 0;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = async () => {
      if (!stopped) clip(); // start the next clip straight away
      if (loud < 3) return; // silence: nothing to send
      try {
        const bytes = new Uint8Array(await new Blob(parts, { type: rec.mimeType }).arrayBuffer());
        const text = await window.spSpeech!.transcribe(bytes, rec.mimeType, context);
        if (text) {
          context = (context + ' ' + text).slice(-600);
          o.onText(text);
        }
      } catch (e) {
        o.onError(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      }
    };
    rec.start();
    setTimeout(() => rec.state !== 'inactive' && rec.stop(), 6000);
  };
  clip();
  return {
    stop() {
      stopped = true;
      clearInterval(meter);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
    },
  };
}
