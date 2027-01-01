import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Panel from '../Panel/Panel';
import Icon from '../Icon/Icon';
import { useAuth } from '../../../context/AuthContext';
import { memberFor } from '../../../data/team';
import { useClaudeTasks, useClaudeSync, useClaudeState, askClaude } from '../../../data/claudeStore';
import { ago } from '../../../utils/format';
import './ClaudeWidget.css';

const LABEL = {
  live: { led: 'green', title: 'Claude is listening', hint: 'Type an ask. It lands in the Claude Code session on Sean\u2019s laptop.' },
  working: { led: 'yellow', title: 'Claude is working', hint: 'It took the last ask and will answer here when done.' },
  off: { led: 'coral', title: 'Claude is off', hint: 'The bridge on Sean\u2019s laptop is not running. Asks still queue and are picked up when it starts.' },
};

/**
 * Dashboard panel: is Claude listening right now, the last few asks with their replies,
 * and a one-line composer. Works anywhere the PMS is open, because it only talks to Firestore.
 */
export default function ClaudeWidget({ limit = 4 }) {
  const { user } = useAuth();
  const me = memberFor(user);
  const { pathname } = useLocation();
  const tasks = useClaudeTasks();
  const sync = useClaudeSync();
  const s = useClaudeState();
  const [text, setText] = useState('');
  const l = LABEL[s.state];
  const recent = tasks.slice(0, limit);
  const send = () => {
    if (!text.trim()) return;
    askClaude({ text, page: pathname, member: me });
    setText('');
  };
  const beat = s.at ? (s.ageS < 60 ? `heartbeat ${Math.round(s.ageS)}s ago` : `last seen ${ago(s.at)} ago`) : 'never seen';
  return (
    <Panel tone="white" className="cw" title={<span className="cw__title"><span className={`dot dot--${l.led}`} aria-hidden="true" /> {l.title}</span>} sub={`${beat}${s.host ? ` · ${s.host}` : ''}${sync.mode === 'firebase' && sync.status !== 'live' ? ' · not synced' : ''}`}>
      <p className="cw__hint muted">{l.hint}</p>
      {recent.length > 0 && (
        <ul className="cw__list">
          {recent.map((t) => (
            <li key={t.id} className={`cw__item cw__item--${t.status}`}>
              <div className="cw__ask"><strong>{t.author}</strong> <span className="muted">· {t.at ? `${ago(t.at)} ago` : ''}</span><br />{t.text}</div>
              {t.reply
                ? <div className="cw__reply"><Icon name="sparkle" size={11} /> {t.reply}</div>
                : <div className="cw__wait muted">{t.status === 'has' ? 'Claude is on it' : s.state === 'off' ? 'Queued until the bridge starts' : 'Sent, waiting for Claude'}</div>}
            </li>
          ))}
        </ul>
      )}
      <form className="cw__form" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Claude to change something" aria-label="Ask Claude" maxLength={4000} />
        <button type="submit" className="btn btn--sm" disabled={!text.trim()}><Icon name="send" size={12} strokeWidth={2.4} /> Send</button>
      </form>
    </Panel>
  );
}
