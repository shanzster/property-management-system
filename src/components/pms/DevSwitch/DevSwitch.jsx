import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../Icon/Icon';
import { useAuth } from '../../../context/AuthContext';
import { DEV_ACCOUNTS } from '../../../services/auth';
import './DevSwitch.css';

/**
 * Development-only account switcher. Rendered only when Vite runs in dev mode,
 * so it never ships in a production build. Signs in through the same stub as
 * the login form.
 */
function DevSwitch() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [skin, setSkinState] = useState(() => {
    try { return localStorage.getItem('nirvana:pms-skin') === 'cream' ? 'cream' : 'dark'; } catch { return 'dark'; }
  });

  if (!import.meta.env.DEV) return null;

  const setSkin = (next) => {
    setSkinState(next);
    try { localStorage.setItem('nirvana:pms-skin', next); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent('nirvana:skin', { detail: next }));
  };

  const switchTo = async (acc) => {
    if (acc.username === user?.username) return setOpen(false);
    setBusy(true);
    await login(acc.username, acc.password);
    setBusy(false);
    setOpen(false);
    navigate('/pms');
  };

  return (
    <div className={`devsw ${open ? 'is-open' : ''}`}>
      {open && (
        <div className="devsw__menu" role="menu">
          <div className="devsw__label">Dev: switch account</div>
          {DEV_ACCOUNTS.map((a) => (
            <button type="button" key={a.username} role="menuitem" className={`devsw__item ${a.username === user?.username ? 'is-current' : ''}`} onClick={() => switchTo(a)} disabled={busy}>
              <span className={`avatar avatar--sm avatar--${a.role === 'ceo' ? 'blue' : a.role === 'ops' ? 'yellow' : 'pink'}`}>{a.name.slice(0, 2).toUpperCase()}</span>
              <span className="devsw__name">{a.name}<small>{a.roleLabel}</small></span>
              {a.username === user?.username && <Icon name="check" size={13} strokeWidth={2.5} />}
            </button>
          ))}
          <div className="devsw__label">Skin</div>
          <div className="seg devsw__seg">
            {[['dark', 'Console'], ['cream', 'Cream']].map(([k, l]) => (
              <button type="button" key={k} className={`seg__btn ${skin === k ? 'is-active' : ''}`} onClick={() => setSkin(k)}>{l}</button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className="devsw__btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} title="Switch dev account">
        <Icon name="users" size={14} />
        <span>Dev · {user?.name}</span>
      </button>
    </div>
  );
}

export default DevSwitch;
