// Kids church helpers.

/**
 * Memory verse game: the verse is shown whole, then with more and more words hidden
 * (each hidden word keeps its first letter), until only first letters remain.
 * Returns slide texts (the last line of each is the reference).
 */
export function memoryVerseSlides(text: string, reference: string, rounds = 4): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  // Hide words in a fixed, spread-out order so each round hides a fair share across the verse.
  const order = words.map((_, i) => i).sort((a, b) => ((a * 7) % 11) - ((b * 7) % 11) || a - b);
  const out: string[] = [];
  for (let r = 0; r <= rounds; r++) {
    const hideCount = Math.round((words.length * r) / rounds);
    const hidden = new Set(order.slice(0, hideCount));
    const line = words.map((w, i) => (hidden.has(i) ? blank(w) : w)).join(' ');
    out.push(`${line}\n— ${reference}`);
  }
  return out;
}

// A full-width low line, so the slide text formatting (which reads __ as underline) leaves it alone.
export const BLANK = '\uFF3F';

function blank(w: string) {
  const m = /^([^A-Za-zÀ-ɏ]*)([A-Za-zÀ-ɏ])([A-Za-zÀ-ɏ'’-]*)(.*)$/.exec(w);
  if (!m) return w;
  return `${m[1]}${m[2]}${BLANK.repeat(Math.max(2, Math.min(3, m[3].length)))}${m[4]}`;
}
