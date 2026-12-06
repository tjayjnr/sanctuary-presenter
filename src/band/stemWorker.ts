// Runs the AI stem separation (HT-Demucs through ONNX Runtime Web) off the main thread.
import * as ort from 'onnxruntime-web/webgpu';
import { DemucsProcessor } from 'demucs-web';

type In = { model: ArrayBuffer; left: Float32Array; right: Float32Array };

self.onmessage = async (e: MessageEvent<In>) => {
  const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);
  try {
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 4) : 1;
    const hasGpu = 'gpu' in navigator && !!(await (navigator as unknown as { gpu: { requestAdapter(): Promise<unknown> } }).gpu.requestAdapter().catch(() => null));
    const p = new DemucsProcessor({
      ort,
      sessionOptions: { executionProviders: hasGpu ? ['webgpu', 'wasm'] : ['wasm'] },
      onProgress: (x) => post({ type: 'progress', value: x.progress }),
    });
    post({ type: 'status', text: hasGpu ? 'Using the graphics card' : 'Using the processor (this can take a while)' });
    await p.loadModel(e.data.model);
    post({ type: 'progress', value: 0 });
    const r = await p.separate(e.data.left, e.data.right);
    const stems = { vocals: r.vocals, drums: r.drums, bass: r.bass, other: r.other };
    const t: Transferable[] = [];
    for (const s of Object.values(stems)) t.push(s.left.buffer, s.right.buffer);
    post({ type: 'done', stems }, t);
  } catch (err) {
    post({ type: 'error', text: String((err as Error)?.message ?? err) });
  }
};
