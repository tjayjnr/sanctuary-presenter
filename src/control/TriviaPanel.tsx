import { useMemo, useState } from 'react';
import type { ServiceItem, TriviaQuestion } from '../types';
import { update, useLib } from '../lib/store';
import { TRIVIA_BANK } from '../lib/triviaBank';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { toast } from '../components/Toast';
import { useCtl } from './ControlApp';
import { uid } from '../lib/util';

/** Bible trivia: pick questions, show a question, then reveal the answer with the next click. */
export function TriviaPanel() {
  const lib = useLib();
  const ctl = useCtl();
  const all = useMemo(() => [...(lib.trivia ?? []), ...TRIVIA_BANK], [lib.trivia]);
  const cats = useMemo(() => [...new Set(all.map((q) => q.category))], [all]);
  const [cat, setCat] = useState('');
  const [diff, setDiff] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [editing, setEditing] = useState<TriviaQuestion | null>(null);

  const list = all.filter((x) => (!cat || x.category === cat) && (!diff || x.difficulty === diff) && (!q || `${x.q} ${x.answer}`.toLowerCase().includes(q.toLowerCase())));
  const round = (ids: string[], title = 'Bible trivia'): ServiceItem => ({ id: uid('it_'), type: 'trivia', title, questionIds: ids, themeId: 'th_worship_night' });
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const showOne = (x: TriviaQuestion) => {
    const item: ServiceItem = { id: `trivia-${x.id}`, type: 'trivia', title: 'Bible trivia', questionIds: [x.id], themeId: 'th_worship_night' };
    ctl.select(item, false);
    ctl.toPreview(item, 0, false);
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <div className="search grow">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" />
        </div>
      </div>
      <div className="panel-head trivia-filters">
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="grow">
          <option value="">All topics</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={diff} onChange={(e) => setDiff(e.target.value)}>
          <option value="">Any level</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </div>
      <div className="hint-line">
        Click a question to preview it. The answer is the next slide, so it only shows when you move on to it. Tick questions to build a round.
      </div>
      <div className="list">
        {list.length === 0 && <div className="empty">No questions match.</div>}
        {list.map((x) => (
          <div key={x.id} className={`trivia-row ${picked.includes(x.id) ? 'picked' : ''}`} onClick={() => showOne(x)}>
            <input type="checkbox" checked={picked.includes(x.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(x.id)} title="Add to round" />
            <div className="trivia-row-text">
              <div>{x.q}</div>
              <div className="muted small">
                {x.answer} · <span className={`lvl ${x.difficulty}`}>{x.difficulty}</span> · {x.category}
              </div>
            </div>
            {x.custom && (
              <span className="row-actions">
                <button className="icon-btn sm" title="Edit" onClick={(e) => (e.stopPropagation(), setEditing(x))}>
                  <Icon name="edit" size={13} />
                </button>
                <button
                  className="icon-btn sm danger"
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    update((d) => void (d.trivia = (d.trivia ?? []).filter((t) => t.id !== x.id)));
                  }}
                >
                  <Icon name="trash" size={13} />
                </button>
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="panel-foot wrap">
        <button className="btn sm" onClick={() => setEditing({ id: uid('tq_'), category: 'Our church', difficulty: 'easy', q: '', answer: '', choices: ['', '', '', ''], custom: true })}>
          <Icon name="plus" /> Write a question
        </button>
        <button
          className="btn sm"
          onClick={() => {
            const pool = list.filter((x) => !picked.includes(x.id));
            const add = [...pool].sort(() => Math.random() - 0.5).slice(0, 10).map((x) => x.id);
            setPicked([...picked, ...add]);
          }}
          title="Pick 10 random questions from the list shown"
        >
          Random 10
        </button>
        <span className="grow" />
        {picked.length > 0 && (
          <>
            <button className="btn sm" onClick={() => setPicked([])}>
              Clear
            </button>
            <button
              className="btn sm btn-primary"
              onClick={() => {
                ctl.addToService(round(picked, `Bible trivia (${picked.length})`));
                setPicked([]);
              }}
            >
              <Icon name="plus" /> Add round of {picked.length}
            </button>
          </>
        )}
      </div>
      {editing && <QuestionEditor q={editing} cats={cats} onClose={() => setEditing(null)} />}
    </div>
  );
}

function QuestionEditor({ q, cats, onClose }: { q: TriviaQuestion; cats: string[]; onClose: () => void }) {
  const [x, setX] = useState<TriviaQuestion>({ ...q, choices: q.choices.length ? [...q.choices] : ['', '', '', ''] });
  const [mc, setMc] = useState(q.choices.length > 0);
  const set = (p: Partial<TriviaQuestion>) => setX((v) => ({ ...v, ...p }));
  const save = () => {
    const choices = mc ? x.choices.map((c) => c.trim()).filter(Boolean) : [];
    if (!x.q.trim() || !x.answer.trim()) return toast('Write the question and its answer', 'error');
    if (mc && !choices.includes(x.answer.trim())) return toast('Pick which choice is the right answer', 'error');
    const out = { ...x, q: x.q.trim(), answer: x.answer.trim(), choices, custom: true };
    update((d) => {
      d.trivia = d.trivia ?? [];
      const i = d.trivia.findIndex((t) => t.id === out.id);
      if (i >= 0) d.trivia[i] = out;
      else d.trivia.unshift(out);
    });
    onClose();
  };
  return (
    <Modal
      title="Trivia question"
      onClose={onClose}
      footer={
        <>
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <label className="field">
        <span>Question</span>
        <textarea rows={3} value={x.q} onChange={(e) => set({ q: e.target.value })} autoFocus />
      </label>
      <label className="check" style={{ marginBottom: 10 }}>
        <input type="checkbox" checked={mc} onChange={(e) => setMc(e.target.checked)} /> Multiple choice
      </label>
      {mc ? (
        <div className="field">
          <span>Choices (click the circle next to the right one)</span>
          {x.choices.map((c, i) => (
            <div key={i} className="choice-row">
              <input type="radio" name="right" checked={!!c && x.answer === c} onChange={() => set({ answer: c })} disabled={!c} />
              <input
                value={c}
                placeholder={`Choice ${'ABCD'[i]}`}
                onChange={(e) => {
                  const choices = [...x.choices];
                  const was = choices[i];
                  choices[i] = e.target.value;
                  set({ choices, answer: x.answer === was ? e.target.value : x.answer });
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        <label className="field">
          <span>Answer</span>
          <input value={x.answer} onChange={(e) => set({ answer: e.target.value })} />
        </label>
      )}
      <div className="field-row">
        <label className="field">
          <span>Topic</span>
          <input value={x.category} list="trivia-cats" onChange={(e) => set({ category: e.target.value })} />
          <datalist id="trivia-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>Level</span>
          <select value={x.difficulty} onChange={(e) => set({ difficulty: e.target.value as TriviaQuestion['difficulty'] })}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <label className="field">
          <span>Bible reference (optional)</span>
          <input value={x.ref ?? ''} onChange={(e) => set({ ref: e.target.value })} placeholder="John 3:16" />
        </label>
      </div>
    </Modal>
  );
}
