import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { update, useLib } from '../lib/store';
import { downloadTranslation, fetchCatalog, licenseLabel, removeTranslation, type CatalogEntry } from '../lib/bibleLibrary';
import { forgetBible } from '../lib/bible';

const POPULAR = ['BSB', 'ENGWEBP', 'eng_lsv', 'eng_kjv', 'eng_asv', 'eng_net', 'engwmb', 'eng_ylt'];

export function BibleLibraryDialog({ onClose, onEsv }: { onClose: () => void; onEsv?: () => void }) {
  const lib = useLib();
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [lang, setLang] = useState('English');
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const installed = new Set(lib.settings.installedBibles.map((b) => b.id));

  useEffect(() => {
    fetchCatalog()
      .then(setCatalog)
      .catch((e) => setError(`Could not reach the online Bible library. Check the internet connection. (${(e as Error).message})`));
  }, []);

  const languages = useMemo(() => {
    const m = new Map<string, number>();
    catalog?.forEach((t) => m.set(t.languageEnglishName || t.language, (m.get(t.languageEnglishName || t.language) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [catalog]);

  const list = useMemo(() => {
    if (!catalog) return [];
    const s = q.trim().toLowerCase();
    return catalog
      .filter((t) => (s ? true : !lang || (t.languageEnglishName || t.language) === lang))
      .filter((t) => !s || [t.name, t.englishName, t.shortName, t.id, t.languageEnglishName, t.languageName].some((x) => x?.toLowerCase().includes(s)))
      .sort((a, b) => {
        const pa = POPULAR.indexOf(a.id);
        const pb = POPULAR.indexOf(b.id);
        if (pa !== pb) return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb);
        return (a.englishName || a.name).localeCompare(b.englishName || b.name);
      })
      .slice(0, 300);
  }, [catalog, q, lang]);

  const download = async (t: CatalogEntry) => {
    setBusy((b) => ({ ...b, [t.id]: true }));
    try {
      const info = await downloadTranslation(t);
      forgetBible(info.id);
      update((d) => {
        d.settings.installedBibles = [...d.settings.installedBibles.filter((x) => x.id !== info.id), info];
      });
      toast(`${info.short} downloaded. It now works offline.`);
    } catch (e) {
      toast(`Download failed: ${(e as Error).message}`, 'error');
    } finally {
      setBusy((b) => ({ ...b, [t.id]: false }));
    }
  };

  const remove = async (id: string) => {
    await removeTranslation(id);
    forgetBible(id);
    update((d) => {
      d.settings.installedBibles = d.settings.installedBibles.filter((x) => x.id !== id);
      if (d.settings.bibleVersion === id) d.settings.bibleVersion = 'KJV';
    });
  };

  return (
    <Modal title="Bible library" wide onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        Download any of {catalog ? catalog.length.toLocaleString() : '1,500+'} free Bible translations in {languages.length ? languages.length.toLocaleString() : '1,100+'} languages. Each
        download works offline afterwards. Versions such as NIV, NKJV, NLT, NASB and AMP are copyrighted by their publishers and are not in this free library.
      </p>
      {onEsv && (
        <div className="esv-card">
          <div>
            <b>ESV</b> <span className="muted small">· English Standard Version · free key from Crossway for church use</span>
          </div>
          <button className="btn sm btn-primary" onClick={onEsv}>
            {lib.settings.esvKey ? 'Change key' : 'Add ESV key'}
          </button>
        </div>
      )}
      {lib.settings.installedBibles.length > 0 && (
        <>
          <h3>Downloaded</h3>
          <div className="bl-list">
            {lib.settings.installedBibles.map((b) => (
              <div key={b.id} className="bl-row">
                <span className="bl-short">{b.short}</span>
                <span className="grow">
                  {b.name} <span className="muted small">· {b.language} · {b.books} books</span>
                </span>
                <button className="btn xs danger" onClick={() => remove(b.id)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <h3>Find a translation</h3>
      <div className="row-gap" style={{ marginTop: 0, marginBottom: 10 }}>
        <div className="search grow">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, abbreviation or language (e.g. Berean, Yoruba, Español, Twi)" autoFocus />
        </div>
        <select value={lang} onChange={(e) => setLang(e.target.value)} disabled={!!q} title="Language">
          <option value="">All languages</option>
          {languages.map(([l, n]) => (
            <option key={l} value={l}>
              {l} ({n})
            </option>
          ))}
        </select>
      </div>
      {error && <div className="error-text">{error}</div>}
      {!catalog && !error && <div className="muted">Loading the library…</div>}
      <div className="bl-list tall">
        {list.map((t) => {
          const lic = licenseLabel(t);
          const id = `ao-${t.id}`;
          return (
            <div key={t.id} className="bl-row" dir="auto">
              <span className="bl-short">{t.shortName || t.id}</span>
              <span className="grow">
                <div>{t.englishName || t.name}</div>
                <div className="muted small">
                  {t.languageEnglishName}
                  {t.languageName && t.languageName !== t.languageEnglishName ? ` (${t.languageName})` : ''} · {t.numberOfBooks} books ·{' '}
                  <a href={t.licenseUrl} target="_blank" rel="noreferrer" className={`lic ${lic.kind}`}>
                    {lic.label}
                  </a>
                </div>
              </span>
              {installed.has(id) ? (
                <span className="pill">Downloaded</span>
              ) : (
                <button className="btn xs btn-primary" disabled={busy[t.id]} onClick={() => download(t)}>
                  {busy[t.id] ? 'Downloading…' : 'Download'}
                </button>
              )}
            </div>
          );
        })}
        {catalog && list.length === 0 && <div className="empty">No translations match.</div>}
      </div>
    </Modal>
  );
}
