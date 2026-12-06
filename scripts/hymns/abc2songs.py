import os, re, json, sys
src = sys.argv[1]; out = sys.argv[2]

def meter_counts(m):
    m = (m or '').upper().replace('.', ' ')
    base = None
    if re.search(r'\bC\s*M\b', m): base = [8,6,8,6]
    elif re.search(r'\bL\s*M\b', m): base = [8,8,8,8]
    elif re.search(r'\bS\s*M\b', m): base = [6,6,8,6]
    nums = [int(x) for x in re.findall(r'\b\d{1,2}\b', m)]
    if base is None and nums: base = nums
    if base is None: return None
    if re.search(r'\bD\b', m) or 'DOUBLE' in m: base = base * 2
    return base

SLOT = [0]
def syllables(tokens_text, slot_base):
    """Turn w: line text into list of [syllable_text, ends_word, note_slot]. '*' and '_' take a note slot."""
    t = tokens_text.replace('\\-', '\u2010')
    t = re.sub(r'\|', ' ', t)
    out = []
    slot = slot_base
    for tok in t.split():
        if tok in ('*', '_'):
            slot += 1; continue
        if tok == '-': continue
        tok = tok.replace('_', '')
        parts = re.split(r'(?<=-)', tok)
        for p in parts:
            if not p: continue
            joined = p.endswith('-')
            txt = p.rstrip('-').replace('~', ' ').replace('\u2010', '-')
            if txt == '': continue
            out.append([txt, not joined, slot]); slot += 1
    return out, slot

def join(sylls):
    s = ''
    for txt, end, *_ in sylls:
        s += txt + (' ' if end else '')
    return re.sub(r'\s+', ' ', s).strip()

def break_slots(sylls, counts):
    """Line-break positions (note slots after which a line ends) for a reference verse."""
    total = len(sylls)
    if counts and sum(counts) and total % sum(counts) == 0:
        slots, i, k = [], 0, 0
        while i < total:
            i += counts[k % len(counts)]; k += 1
            slots.append(sylls[min(i, total) - 1][2])
        return slots
    # punctuation-based, ~4-10 words per line
    slots, words = [], 0
    for idx, (txt, end, slot) in enumerate(sylls):
        if end: words += 1
        strong = re.search(r'[;:.!?]$', txt)
        comma = re.search(r',$', txt)
        if end and ((strong and words >= 3) or (comma and words >= 6)):
            slots.append(slot); words = 0
        elif end and words >= 11:
            slots.append(slot); words = 0
    if sylls and (not slots or slots[-1] != sylls[-1][2]): slots.append(sylls[-1][2])
    return slots

def lines_by_slots(sylls, slots):
    lines, cur, si = [], [], 0
    for syl in sylls:
        cur.append(syl)
        while si < len(slots) and syl[2] >= slots[si]:
            if cur and syl[1]:
                lines.append(join(cur)); cur = []
                si += 1
            else:
                break
    if cur: lines.append(join(cur))
    return [l for l in lines if l]

def to_lines(sylls, counts):
    total = len(sylls)
    if counts and sum(counts) > 0:
        # cycle the meter if the stream is a whole multiple
        if total % sum(counts) == 0:
            lines, i, k = [], 0, 0
            while i < total:
                n = counts[k % len(counts)]
                lines.append(join(sylls[i:i+n])); i += n; k += 1
            return lines
    # fallback: break at punctuation, aiming for ~6-12 words per line
    text = join(sylls)
    parts = re.split(r'(?<=[,;:.!?])\s+', text)
    lines, cur = [], ''
    for p in parts:
        if cur and len((cur + ' ' + p).split()) > 9:
            lines.append(cur); cur = p
        else:
            cur = (cur + ' ' + p).strip()
    if cur: lines.append(cur)
    return lines

def clean_label(s):
    return re.sub(r'^\s*\d+\.\s*', '', s)

def name_of(a):
    a = re.sub(r'\(.*?\)', '', a or '').strip()
    if a.lower() in ('', 'none', 'unknown', 'anonymous', 'traditional'): return a.title() if a else ''
    names = []
    for one in a.split(';'):
        one = one.strip()
        if ',' in one:
            last, first = [x.strip() for x in one.split(',', 1)]
            one = f'{first} {last}'
        names.append(one)
    return ', '.join(n for n in names if n)

songs = []
for folder in sorted(os.listdir(src)):
    d = os.path.join(src, folder)
    if not os.path.isdir(d): continue
    abcs = sorted(f for f in os.listdir(d) if f.endswith('.abc'))
    if not abcs: continue
    raw = open(os.path.join(d, abcs[0]), 'rb').read()
    try: text = raw.decode('utf-8')
    except UnicodeDecodeError: text = raw.decode('latin-1')
    title = re.search(r'^T:\s*(.+)$', text, re.M)
    title = title.group(1).strip() if title else folder.replace('_', ' ')
    author = re.search(r'^%OHAUTHOR\s+(.+)$', text, re.M)
    translator = re.search(r'^%OHTRANSLATOR\s+(.+)$', text, re.M)
    meter = re.search(r'^%OHMETRICAL\s+(.+)$', text, re.M)
    cp = re.search(r'copyright:\s*([^.\n]+)', text, re.I)
    if cp and 'public domain' not in cp.group(1).lower():
        continue  # only public-domain texts
    counts = meter_counts(meter.group(1) if meter else '')
    lines = text.split('\n')
    # first voice id
    v = re.search(r'^\[V:\s*(\S+?)\]', text, re.M)
    first_voice = v.group(1) if v else None
    blocks = []  # list of lists of w: lines for first voice
    cur_voice = None; cur = None
    for ln in lines:
        mv = re.match(r'^\[V:\s*(\S+?)\]', ln)
        if mv:
            cur_voice = mv.group(1)
            if cur_voice == first_voice:
                cur = []; blocks.append(cur)
            else:
                cur = None
            continue
        if ln.startswith('w:') and cur is not None:
            cur.append(ln[2:].strip())
        elif not first_voice and re.match(r'^[A-Ga-gz|\[]', ln) and not ln.startswith('w:'):
            cur = []; blocks.append(cur)
    blocks = [b for b in blocks if b]
    if not blocks: continue
    nv = max(len(b) for b in blocks)
    verses = [[] for _ in range(nv)]
    refrain = []
    vslot = 0; rslot = 0
    for b in blocks:
        if len(b) == 1 and nv > 1:
            r, rslot = syllables(b[0], rslot); refrain += r
        else:
            ends = []
            for i, l in enumerate(b):
                r, e = syllables(l, vslot); verses[i] += r; ends.append(e)
            vslot = max(ends) if ends else vslot
    # strip verse numbers from the first syllable
    for vs in verses:
        if vs:
            vs[0][0] = re.sub(r'^\s*\d+\.\s*', '', vs[0][0])
    extra = []
    curW = []
    for ln in lines:
        if ln.startswith('W:'):
            t = ln[2:].strip()
            if not t:
                if curW: extra.append(curW); curW = []
            else:
                curW.append(clean_label(t) if not curW else t)
    if curW: extra.append(curW)
    vcounts = counts
    if refrain and counts:
        vcounts = None  # meter includes refrain lines; fall back unless it divides evenly
        vlen = len(verses[0])
        c = counts
        if vlen and sum(c) and vlen % sum(c) == 0: vcounts = c
    out_secs = []
    ref_counts = vcounts if vcounts else (counts if not refrain else None)
    ref_slots = break_slots(verses[0], ref_counts) if verses and verses[0] else []
    for i, vs in enumerate(verses):
        if not vs: continue
        ls = lines_by_slots(vs, ref_slots) if ref_slots else to_lines(vs, ref_counts)
        out_secs.append((f'Verse {i+1}', ls))
    for j, w in enumerate(extra):
        out_secs.append((f'Verse {len(out_secs)+1}', [x for x in w if not x.startswith('(')]))
    body = []
    if refrain:
        rl = lines_by_slots(refrain, break_slots(refrain, None))
    for idx, (label, ls) in enumerate(out_secs):
        body.append(f'[{label}]'); body += ls; body.append('')
        if refrain and idx == 0:
            body.append('[Chorus]'); body += rl; body.append('')
    arrangement = ''
    if refrain:
        arrangement = ' '.join(f'V{i+1} C' for i in range(len(out_secs)))
    txt = '\n'.join(body).strip()
    if len(txt) < 40: continue
    auth = name_of(author.group(1) if author else '')
    tr = name_of(translator.group(1) if translator else '')
    if tr and tr.lower() != 'none': auth = f'{auth} (tr. {tr})' if auth else f'tr. {tr}'
    songs.append({'title': title, 'author': auth, 'text': txt, 'arrangement': arrangement, 'meter': meter.group(1).strip() if meter else ''})
json.dump(songs, open(out, 'w'), ensure_ascii=False, indent=0)
print(len(songs))
