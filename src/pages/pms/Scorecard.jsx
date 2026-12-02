import { useMemo, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { SCORED_PEOPLE, isCeo } from '../../data/roles';
import { scorecard, history, weekInfo, WEEKS_BACK, COMMENTS, AUTHORS, personFor } from '../../data/scorecards';
import './Scorecard.css';

function fmtValue(m, v) {
  if (v == null) return '—';
  if (m.unit === '$') return `$${v}`;
  if (m.unit === '%') return `${v}%`;
  if (m.unit === 'min') return `${v} min`;
  if (m.unit === '/5') return `${v} / 5`;
  return `${v} ${m.unit}`;
}

function fmtTarget(m) {
  const t = m.better === 'low' ? `≤ ${m.target}` : `≥ ${m.target}`;
  if (m.unit === '$') return `$${m.target} or less`;
  if (m.unit === '%') return `${t}%`;
  if (m.unit === 'min') return `${t} min`;
  if (m.unit === '/5') return `${m.target} of 5`;
  return `${t} ${m.unit}`;
}

/* ---------- Score panel with six-week sparkline ---------- */

function ScorePanel({ person, card, hist }) {
  const prev = hist[hist.length - 2];
  const delta = prev ? card.score - prev.score : 0;
  const w = 100;
  const h = 36;
  const pts = hist.map((c, i) => `${(i / (hist.length - 1)) * w},${h - 3 - (c.score / 100) * (h - 6)}`);
  return (
    <Panel tone={person.tone} shape={person.id === 'sean' ? 'heart' : 'cross'} className="sc-score">
      <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{card.week.isCurrent ? 'This week so far' : card.week.label}</div>
      <div className="sc-score__big">
        <span className="sc-score__num">{card.score}</span>
        <span className="sc-score__of">/ 100</span>
      </div>
      <div className="hstack" style={{ marginBottom: '0.6rem' }}>
        <span className={`chip chip--${card.grade.tone === 'coral' ? 'coral' : card.grade.tone === 'green' ? 'green' : 'white'}`}>{card.grade.label}</span>
        <span className="chip chip--ghost">{delta >= 0 ? '+' : ''}{delta} vs last week</span>
      </div>
      <svg className="sc-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        <polyline points={pts.join(' ')} fill="none" stroke="var(--cc-text)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {hist.map((c, i) => (
          <circle key={c.week.key} cx={(i / (hist.length - 1)) * w} cy={h - 3 - (c.score / 100) * (h - 6)} r={i === hist.length - 1 ? 2.6 : 1.6} fill="var(--cc-text)" />
        ))}
      </svg>
      <div className="sc-spark__axis">{hist.map((c) => <span key={c.week.key}>{c.week.short}</span>)}</div>
    </Panel>
  );
}

/* ---------- Metric rows ---------- */

function MetricRows({ card }) {
  return (
    <Panel tone="white" title="How the score is built" sub="Each line is weighted; hitting the target scores the full weight.">
      <ul className="sc-metrics">
        {card.rows.map((r) => (
          <li key={r.id} className={`sc-metric ${r.met ? 'is-met' : ''}`}>
            <div className="sc-metric__head">
              <span className={`sc-metric__mark ${r.met ? 'is-met' : r.score >= 80 ? 'is-close' : 'is-miss'}`}>
                <Icon name={r.met ? 'check' : r.score >= 80 ? 'minus' : 'x'} size={11} strokeWidth={3} />
              </span>
              <div className="sc-metric__main">
                <div className="sc-metric__label">{r.label}</div>
                <div className="sc-metric__meta">Target {fmtTarget(r)} · {r.source} · weight {r.weight}</div>
              </div>
              <div className="sc-metric__value">
                <strong>{fmtValue(r, r.value)}</strong>
                <span className="muted">{r.score} pts</span>
              </div>
            </div>
            <div className="bar">
              <span className={`bar__fill ${r.met ? 'bar__fill--green' : r.score >= 80 ? 'bar__fill--yellow' : 'bar__fill--coral'}`} style={{ width: `${Math.min(100, r.attainment * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function WinsMisses({ card }) {
  const wins = card.rows.filter((r) => r.met);
  const misses = card.rows.filter((r) => !r.met).sort((a, b) => a.score - b.score);
  return (
    <div className="grid-2">
      <Panel tone="green" shape="star" title="Hit this week">
        {wins.length === 0 && <div className="panel__sub">Nothing at target yet.</div>}
        <ul className="sc-list">{wins.map((r) => <li key={r.id}><Icon name="check" size={13} strokeWidth={2.5} /> {r.label} · {fmtValue(r, r.value)}</li>)}</ul>
      </Panel>
      <Panel tone="coral" shape="triangle" title="Short of target">
        {misses.length === 0 && <div className="panel__sub">Everything is on target.</div>}
        <ul className="sc-list">{misses.map((r) => <li key={r.id}><Icon name="alert" size={13} /> {r.label} · {fmtValue(r, r.value)} vs {fmtTarget(r)}</li>)}</ul>
      </Panel>
    </div>
  );
}

/* ---------- Comments ---------- */

function Comments({ person, week, comments, onAdd, me, ceo }) {
  const [text, setText] = useState('');
  const thread = comments.filter((c) => c.person === person.id && c.week === week.key);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd({ id: `n${Date.now()}`, person: person.id, week: week.key, author: me, at: 'Just now', text: text.trim() });
    setText('');
  };
  return (
    <Panel tone="beige" className="sc-comments" title="Comments" sub={ceo ? `From you and ${person.name}` : 'From Yash and Khush'}>
      {thread.length === 0 && <div className="empty">No comments for this week yet.</div>}
      <ul className="sc-thread">
        {thread.map((c) => {
          const a = AUTHORS[c.author];
          const own = c.author === person.id;
          return (
            <li key={c.id} className={`sc-comment ${own ? 'sc-comment--reply' : ''}`}>
              <span className={`avatar avatar--${a.tone}`}>{a.initials}</span>
              <div className="sc-comment__body">
                <div className="sc-comment__head"><strong>{a.name}</strong> <span className="muted">{a.role} · {c.at}</span></div>
                <div className="sc-comment__text">{c.text}</div>
              </div>
            </li>
          );
        })}
      </ul>
      <form className="sc-compose" onSubmit={submit}>
        <textarea className="input sc-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={ceo ? `Leave a comment for ${person.name}…` : 'Reply to Yash and Khush…'} />
        <div className="spread">
          <span className="muted" style={{ fontSize: '0.7rem' }}>{ceo ? `${person.name} sees this on their dashboard.` : 'Only you and the CEOs see this thread.'}</span>
          <button type="submit" className="btn btn--sm" disabled={!text.trim()}><Icon name="send" size={13} /> {ceo ? 'Post comment' : 'Reply'}</button>
        </div>
      </form>
    </Panel>
  );
}

/* ---------- Page ---------- */

function Scorecard() {
  const { user } = useAuth();
  const ceo = isCeo(user);
  const own = personFor(user);
  const [personId, setPersonId] = useState(own ?? SCORED_PEOPLE[0].id);
  const [offset, setOffset] = useState(0);
  const [comments, setComments] = useState(COMMENTS);

  const person = SCORED_PEOPLE.find((p) => p.id === (ceo ? personId : own)) ?? SCORED_PEOPLE[0];
  const card = useMemo(() => scorecard(person.id, offset), [person.id, offset]);
  const hist = useMemo(() => history(person.id), [person.id]);
  const week = weekInfo(offset);
  const me = ceo ? (user.username ?? 'yash') : person.id;

  return (
    <div className="page sc">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">{ceo ? 'Weekly scorecards' : `Your week, ${user?.name}`}</h1>
          <p className="page-head__lede">
            {ceo
              ? 'How Sean and Kimberly did against their targets this week, with your comments. The score is built from the same numbers the dashboards show.'
              : 'How your week is scoring against the targets in Settings, and what Yash and Khush had to say about it.'}
          </p>
        </div>
        <div className="page-head__tools">
          {ceo && (
            <div className="seg">
              {SCORED_PEOPLE.map((p) => (
                <button type="button" key={p.id} className={`seg__btn ${person.id === p.id ? 'is-active' : ''}`} onClick={() => setPersonId(p.id)}>
                  {p.name} · {p.role === 'marketing' ? 'Marketing' : 'Operations'}
                </button>
              ))}
            </div>
          )}
          <div className="hstack">
            <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Previous week" onClick={() => setOffset((o) => Math.min(WEEKS_BACK - 1, o + 1))} disabled={offset >= WEEKS_BACK - 1}><Icon name="chevronLeft" size={14} strokeWidth={2.4} /></button>
            <span className="chip chip--ink chip--lg">{week.label}</span>
            <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Next week" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0}><Icon name="chevronRight" size={14} strokeWidth={2.4} /></button>
          </div>
        </div>
      </div>

      {ceo && (
        <div className="sc-team">
          {SCORED_PEOPLE.map((p) => {
            const c = scorecard(p.id, offset);
            const latest = comments.filter((x) => x.person === p.id && x.week === week.key && x.author !== p.id).slice(-1)[0];
            return (
              <button type="button" key={p.id} className={`sc-team__card panel panel--${p.tone} ${person.id === p.id ? 'is-active' : ''}`} onClick={() => setPersonId(p.id)}>
                <span className={`avatar avatar--lg avatar--${p.tone}`} style={{ background: 'var(--cc-paper)', color: 'var(--cc-text)' }}>{p.initials}</span>
                <span className="sc-team__main">
                  <span className="sc-team__name">{p.name} <span className="muted">· {p.role === 'marketing' ? 'Marketing' : 'Operations'}</span></span>
                  <span className="sc-team__comment">{latest ? `“${latest.text}”` : 'No comment yet this week.'}</span>
                </span>
                <span className="sc-team__score"><strong>{c.empty ? '–' : c.score}</strong><span className={`chip ${c.grade.tone === 'green' ? 'chip--green' : c.grade.tone === 'coral' ? 'chip--coral' : 'chip--white'}`}>{c.grade.label}</span></span>
              </button>
            );
          })}
        </div>
      )}

      <div className="page page--rail">
        <div className="page__main">
          {card.empty ? (
            <Panel tone={person.tone} shape="cross" className="sc-score">
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{card.week.label}</div>
              <h2 className="panel__title" style={{ marginTop: '0.3rem' }}>No score yet</h2>
              <p className="muted" style={{ fontSize: '0.8rem', lineHeight: 1.5 }}>{person.name}&apos;s numbers are not tracked in the PMS yet: reply times, inspections and the direct-booking gate live in Hospitable and Slack. The metrics below are what the score will be built from once they are.</p>
              <ul className="sc-list sc-list--muted" style={{ marginTop: '0.5rem' }}>{card.rows.map((r) => <li key={r.id}><strong>{r.label}</strong> · target {r.target}{r.unit ?? ''} · weight {r.weight}</li>)}</ul>
            </Panel>
          ) : (
            <>
              <div className="sc-top">
                <ScorePanel person={person} card={card} hist={hist} />
                <WinsMisses card={card} />
              </div>
              <MetricRows card={card} />
            </>
          )}
        </div>
        <aside className="page__rail">
          <Comments person={person} week={week} comments={comments} onAdd={(c) => setComments((cs) => [...cs, c])} me={me} ceo={ceo} />
          <Panel tone="white" title="How scoring works">
            <ul className="sc-list sc-list--muted">
              <li>Targets come from Settings. Weights add up to 100.</li>
              <li>A metric at or past its target scores its full weight; below target it scores proportionally.</li>
              <li>The week closes Sunday night. The current week is live and partial.</li>
              <li>Only Sean and Kimberly are scored. CEOs read and comment.</li>
            </ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

export default Scorecard;
