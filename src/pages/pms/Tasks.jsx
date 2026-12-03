import { useEffect, useMemo, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { fmtDate, isToday, startOfDay, startOfWeek } from '../../utils/dates';
import { PRIORITY, PEOPLE, PROPS } from '../../data/ops';
import { useTasks, useTaskSync, addTask, toggleTask, removeTask, taskSnapshot, restoreTasks, clearTasks } from '../../data/taskStore';
import './Tasks.css';

/** CEOs see the team's tasks by person; Sean and Kimberly see their own first. */
const VIEWS_BY_ROLE = {
  ceo: [
    { id: 'sean', label: 'Sean' },
    { id: 'kim', label: 'Kimberly' },
    { id: 'team', label: 'Team' },
    { id: 'all', label: 'All' },
    { id: 'overdue', label: 'Overdue' },
  ],
  other: [
    { id: 'mine', label: 'Mine' },
    { id: 'all', label: 'All' },
    { id: 'overdue', label: 'Overdue' },
  ],
};

const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function isOverdue(t) {
  return t.status === 'open' && t.due && t.due < startOfDay(new Date());
}

function AddTaskDrawer({ onClose, onAdd, defaultAssignee }) {
  const [form, setForm] = useState({ title: '', assignee: defaultAssignee, due: localDate(new Date()), priority: 'medium', linked: '', property: '' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Add task">
        <div className="drawer__head">
          <h2 className="drawer__title">Add task</h2>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={(e) => { e.preventDefault(); if (form.title.trim()) onAdd(form); }}>
          <label className="tsk-field"><span className="eyebrow">Title</span><input className="input" value={form.title} onChange={set('title')} placeholder="What needs doing" autoFocus /></label>
          <label className="tsk-field"><span className="eyebrow">Assignee</span>
            <select className="input select" value={form.assignee} onChange={set('assignee')}>
              {Object.values(PEOPLE).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="tsk-field"><span className="eyebrow">Due date</span><input className="input" type="date" value={form.due} onChange={set('due')} /></label>
          <label className="tsk-field"><span className="eyebrow">Priority</span>
            <select className="input select" value={form.priority} onChange={set('priority')}>
              {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="tsk-field"><span className="eyebrow">Home</span>
            <select className="input select" value={form.property} onChange={set('property')}>
              <option value="">None</option>
              {Object.values(PROPS).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="tsk-field"><span className="eyebrow">Linked object</span><input className="input" value={form.linked} onChange={set('linked')} placeholder="TKT-112, RES-2291, INC-120 …" /></label>
          <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={!form.title.trim()}>Create task</button>
          </div>
        </form>
      </aside>
    </>
  );
}

function Tasks() {
  const { user } = useAuth();
  const ceo = user?.role === 'ceo';
  const me = user?.role === 'ops' ? 'kim' : user?.role === 'marketing' ? 'sean' : (user?.username ?? 'yash');
  const VIEWS = ceo ? VIEWS_BY_ROLE.ceo : VIEWS_BY_ROLE.other;
  const [view, setView] = useState(ceo ? 'team' : 'mine');
  const tasks = useTasks();
  const sync = useTaskSync();
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });

  // The view picks whose tasks the whole page is about: the table, the cards and the Done list all agree.
  const people = view === 'mine' ? [me] : view === 'sean' || view === 'kim' ? [view] : view === 'team' ? ['sean', 'kim'] : null;
  const peopleKey = people ? people.join(',') : '';
  const scoped = useMemo(() => (peopleKey ? tasks.filter((t) => peopleKey.split(',').includes(t.assignee)) : tasks), [tasks, peopleKey]);
  const scopeLabel = !people ? 'across the team' : people.length > 1 ? 'Sean and Kimberly' : people[0] === me ? 'yours' : `for ${PEOPLE[people[0]]?.name ?? people[0]}`;

  const rows = useMemo(() => {
    const open = scoped.filter((t) => t.status === 'open');
    if (view === 'overdue') return open.filter(isOverdue);
    return open;
  }, [scoped, view]);

  const monday = startOfWeek(new Date());
  const openCount = scoped.filter((t) => t.status === 'open').length;
  const dueToday = scoped.filter((t) => t.status === 'open' && t.due && isToday(t.due)).length;
  const overdueList = scoped.filter(isOverdue);
  const oldest = overdueList.length ? Math.max(...overdueList.map((t) => Math.round((startOfDay(new Date()) - t.due) / 86400000))) : 0;
  const doneList = scoped.filter((t) => t.status === 'done').sort((a, b) => (b.doneAt?.getTime() ?? 0) - (a.doneAt?.getTime() ?? 0));
  const doneWeek = doneList.filter((t) => !t.doneAt || t.doneAt >= monday).length;

  const toggle = (id) => {
    const t = toggleTask(id);
    if (t) notify(t.status === 'done' ? `Done: “${t.title}”.` : `Reopened “${t.title}”.`);
  };
  const add = (f) => {
    const t = addTask({ title: f.title, assignee: f.assignee, due: f.due, priority: f.priority, linked: f.linked, property: f.property, createdBy: me });
    setAdding(false);
    notify(`Added “${t.title}” for ${PEOPLE[t.assignee]?.name ?? t.assignee}.`);
  };
  const remove = (t) => {
    const before = taskSnapshot();
    removeTask(t.id);
    notify(`Deleted “${t.title}”.`, () => restoreTasks(before));
  };
  const person = (id) => PEOPLE[id] ?? { id, name: id, initials: id.slice(0, 2).toUpperCase(), tone: 'beige' };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Tasks</h1>
          <p className="page-head__lede">In-app tasks with an assignee, a due date and a link back to the ticket, reservation or incident that raised them. Shared with the whole team.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg">
            {VIEWS.map((v) => <button type="button" key={v.id} className={`seg__btn ${view === v.id ? 'is-active' : ''}`} onClick={() => setView(v.id)}>{v.label}</button>)}
          </div>
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> Add task</button>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="blue" shape="star"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Open</div><div className="stat__value">{openCount}</div><div className="panel__sub">{scopeLabel}</div></Panel>
        <Panel tone="yellow" shape="cross"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Due today</div><div className="stat__value">{dueToday}</div><div className="panel__sub">in the 5 PM reminder</div></Panel>
        <Panel tone="coral" shape="triangle"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Overdue</div><div className="stat__value">{overdueList.length}</div><div className="panel__sub">{overdueList.length ? `oldest ${oldest} day${oldest === 1 ? '' : 's'}` : 'nothing late'}</div></Panel>
        <Panel tone="green" shape="heart"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Done this week</div><div className="stat__value">{doneWeek}</div><div className="panel__sub">{doneWeek ? 'nice pace' : 'nothing closed yet'}</div></Panel>
      </div>

      <Panel tone="white" flush>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th /><th>Task</th><th>Assignee</th><th>Due</th><th>Priority</th><th>Linked</th><th>Property</th><th /></tr></thead>
            <tbody>
              {rows.map((t) => {
                const p = person(t.assignee);
                const late = isOverdue(t);
                return (
                  <tr key={t.id} className={t.status === 'done' ? 'tsk-done' : ''}>
                    <td style={{ width: 40 }}>
                      <button type="button" className={`check__box tsk-check ${t.status === 'done' ? 'is-on' : ''}`} aria-label="Toggle done" onClick={() => toggle(t.id)}>
                        {t.status === 'done' && <Icon name="check" size={11} strokeWidth={3} />}
                      </button>
                    </td>
                    <td style={{ whiteSpace: 'normal', minWidth: 260 }}>{t.title}<span className="sub">{t.id}</span></td>
                    <td style={{ fontWeight: 400 }}><span className="hstack" style={{ gap: '0.4rem' }}><span className={`avatar avatar--sm avatar--${p.tone}`}>{p.initials}</span>{p.name}</span></td>
                    <td><span className={`chip ${late ? 'chip--coral' : t.due && isToday(t.due) ? 'chip--yellow' : 'chip--white'}`}>{t.due ? isToday(t.due) ? 'Today' : fmtDate(t.due) : 'No date'}{late ? ' · overdue' : ''}</span></td>
                    <td><span className={`chip ${PRIORITY[t.priority]?.tone ? `chip--${PRIORITY[t.priority].tone}` : ''}`}>{PRIORITY[t.priority]?.label ?? t.priority}</span></td>
                    <td>{t.linked ? <span className="chip chip--blue">{t.linked}</span> : <span className="muted">—</span>}</td>
                    <td>{t.property && PROPS[t.property] ? <span className={`chip chip--${PROPS[t.property].tone}`}>{PROPS[t.property].short}</span> : <span className="muted">—</span>}</td>
                    <td style={{ width: 40 }}><button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Delete task" title="Delete" onClick={() => remove(t)}><Icon name="x" size={12} strokeWidth={2.4} /></button></td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={8}><div className="empty">{tasks.length === 0 ? 'No tasks yet. Add the first one.' : view === 'mine' ? 'Nothing on your list. Add a task, or switch to All for the team’s.' : 'Nothing in this view.'}</div></td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel tone="beige" title="Done" action={<span className="chip chip--white">{doneList.length}</span>}>
        {doneList.length === 0 && <div className="muted" style={{ fontSize: '0.78rem' }}>Nothing closed yet.</div>}
        <ul className="rows">
          {doneList.slice(0, 12).map((t) => (
            <li key={t.id} className="row row--static" style={{ background: 'var(--cc-paper)' }}>
              <button type="button" className="check__box tsk-check is-on" aria-label="Reopen" onClick={() => toggle(t.id)}><Icon name="check" size={11} strokeWidth={3} /></button>
              <span className="row__main"><span className="row__title tsk-strike">{t.title}</span><span className="row__meta">{person(t.assignee).name} · done {t.doneAt ? fmtDate(t.doneAt) : 'today'}</span></span>
              {t.linked && <span className="chip chip--white">{t.linked}</span>}
            </li>
          ))}
        </ul>
        <div className="tsk-store muted">
          <span>
            <span className={`dot ${sync.status === 'live' ? 'dot--green' : sync.status === 'error' ? 'dot--coral' : sync.status === 'connecting' ? 'dot--yellow' : ''}`} />{' '}
            {tasks.length} tasks ·{' '}
            {sync.mode === 'local' && 'saved on this device'}
            {sync.mode === 'firebase' && sync.status === 'live' && `shared via Firebase (${sync.project})`}
            {sync.mode === 'firebase' && sync.status === 'connecting' && 'connecting to Firebase…'}
            {sync.mode === 'firebase' && sync.status === 'error' && 'saved on this device'}
          </span>
          {tasks.length > 0 && <button type="button" className="link" onClick={() => { const before = taskSnapshot(); clearTasks(); notify(`Cleared ${before.length} tasks.`, () => restoreTasks(before)); }}>Clear all</button>}
        </div>
      </Panel>

      {adding && <AddTaskDrawer onClose={() => setAdding(false)} onAdd={add} defaultAssignee={ceo ? 'kim' : me} />}
      {toast && (
        <div className="soc-toast" role="status" key={toast.key}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

export default Tasks;
