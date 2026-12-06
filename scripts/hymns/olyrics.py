import os, re, sys, json
import xml.etree.ElementTree as ET
src = sys.argv[1]; out = sys.argv[2]
NS = '{http://openlines.info/namespace/2009/song}'
songs = {}
stats = {}
for book in sorted(os.listdir(src)):
    d = os.path.join(src, book)
    if not os.path.isdir(d) or book.startswith('.') or book == 'drivers': continue
    for f in sorted(os.listdir(d)):
        if not f.endswith('.xml'): continue
        try: root = ET.parse(os.path.join(d, f)).getroot()
        except Exception: continue
        p = root.find(NS+'properties')
        cp = (p.findtext(NS+'copyright') or '').strip()
        stats[cp[:30]] = stats.get(cp[:30], 0) + 1
        if cp.lower() != 'public domain': continue
        title = (p.findtext(f'{NS}titles/{NS}title') or '').strip()
        authors = [a.text.strip() for a in p.findall(f'{NS}authors/{NS}author') if a.text and a.text.strip()]
        ccli = (p.findtext(NS+'ccliNo') or '').strip()
        verses = root.findall(f'{NS}lyrics/{NS}verse')
        secs = []
        order = []
        for v in verses:
            name = v.get('name', 'v')
            lines = v.find(NS+'lines')
            if lines is None: continue
            text = ''.join(lines.itertext())
            text = '\n'.join(l.strip() for l in text.replace('\r', '').split('\n') if l.strip())
            if not text: continue
            m = re.match(r'([a-z]+)(\d*)', name)
            kind = {'v': 'Verse', 'c': 'Chorus', 'b': 'Bridge', 'p': 'Pre-Chorus', 'e': 'Ending'}.get(m.group(1) if m else 'v', 'Verse')
            num = m.group(2) if m else ''
            label = f'{kind} {num}'.strip() if kind == 'Verse' or num else kind
            if kind == 'Verse' and not num: label = f'Verse {sum(1 for s in secs if s[0].startswith("Verse"))+1}'
            secs.append((label, text))
        if not secs or not title: continue
        has_chorus = any(s[0] == 'Chorus' for s in secs)
        body = '\n\n'.join(f'[{l}]\n{t}' for l, t in secs)
        arr = ''
        if has_chorus:
            vs = [s[0] for s in secs if s[0].startswith('Verse')]
            arr = ' '.join(f"V{v.split()[-1]} C" for v in vs)
        key = re.sub(r'[^a-z]', '', title.lower())
        if key in songs and len(songs[key]['text']) >= len(body): continue
        songs[key] = {'title': title, 'author': ', '.join(authors), 'text': body, 'arrangement': arr, 'ccli': ccli}
json.dump(list(songs.values()), open(out, 'w'), ensure_ascii=False, indent=0)
print(len(songs)); print(sorted(stats.items(), key=lambda x: -x[1])[:8])
