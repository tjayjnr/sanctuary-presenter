import { useEffect, useState } from 'react';

type T = { id: number; text: string; kind: 'info' | 'error' };
let push: ((t: T) => void) | null = null;
let n = 0;

export function toast(text: string, kind: T['kind'] = 'info') {
  push?.({ id: ++n, text, kind });
}

export function Toasts() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    push = (t) => {
      setItems((x) => [...x, t]);
      setTimeout(() => setItems((x) => x.filter((y) => y.id !== t.id)), 3200);
    };
    return () => {
      push = null;
    };
  }, []);
  return (
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
