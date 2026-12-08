import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../Icon/Icon';
import { testAlert, useAlertLog, unreadAlerts, markAlertsRead, clearAlertLog } from '../../../services/alerts';
import './Alerts.css';

function Switch({ on, label, hint, onClick, disabled }) {
  return (
    <button type="button" className={`alrow ${on ? 'is-on' : ''}`} role="switch" aria-checked={on} onClick={onClick} disabled={disabled}>
      <span className="alrow__text">
        <span className="alrow__label">{label}</span>
        {hint && <span className="alrow__hint">{hint}</span>}
      </span>
      <span className="alrow__knob" aria-hidden="true" />
    </button>
  );
}

function when(d) {
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.round(diff / 60000)} min ago`;
  if (diff < 86400000) return `${Math.round(diff / 3600000)} h ago`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/**
 * The bell in the top bar. Opens the notifications panel: the last fifty
 * alerts (newest first, unread marked, click opens what it is about), then
 * the chime switch, the desktop notification switch (asks the browser for
 * permission), a line on push to this device, and a test button that fires
 * every layer that is on. Opening the panel marks the list as read.
 * `alerts` is useAlerts(); `badge` also lights the dot for unread chat / waiting posts.
 */
export default function AlertsMenu({ alerts, badge }) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();
  const log = useAlertLog();
  const unread = unreadAlerts(log);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    // Seen: once the list is on screen the dot goes out, and it stays out for what is already there.
    const t = setTimeout(markAlertsRead, 1200);
    return () => { clearTimeout(t); markAlertsRead(); document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const openEntry = (e) => {
    setOpen(false);
    if (!e.to) return;
    if (/^https?:/.test(e.to)) window.open(e.to, '_blank', 'noopener');
    else navigate(e.to);
  };

  const blocked = alerts.permission === 'denied';
  const desktopHint = !alerts.supported ? 'This browser cannot show system notifications.'
    : blocked ? 'Blocked for this site. Allow notifications in the browser’s site settings, then reload.'
      : alerts.on ? 'A system notification shows even when another window is on top.'
        : 'Also show a system notification (the browser will ask once).';
  const pushLine = !alerts.on ? null
    : alerts.push === 'on' ? 'Push to this device is on: due posts reach it with the PMS closed.'
      : alerts.push === 'no-server' ? 'Push with the PMS closed needs VAPID keys on the server; everything else works.'
        : alerts.push === 'error' ? `Push to this device failed: ${alerts.pushNote}`
          : alerts.push === 'subscribing' ? 'Subscribing this device to push…'
            : 'No push on this device (open the installed app or the live site).';
  const lit = alerts.sound || alerts.on;
  const label = unread ? `Notifications, ${unread} new` : 'Notifications';

  return (
    <div className="albell" ref={box}>
      <button type="button" className={`top__icon ${lit ? 'is-on' : ''}`} aria-label={label} aria-haspopup="dialog" aria-expanded={open} title={label} onClick={() => setOpen((v) => !v)}>
        <Icon name="bell" size={17} />
        {unread > 0 ? <span className="top__badge top__badge--count">{unread > 9 ? '9+' : unread}</span> : badge ? <span className="top__badge" /> : null}
      </button>
      {open && (
        <div className="albell__menu" role="dialog" aria-label="Notifications">
          <div className="albell__head albell__head--row">
            <strong>Notifications</strong>
            <span className="albell__headtools">
              {unread > 0 && <span className="albell__new">{unread} new</span>}
              {log.length > 0 && <button type="button" className="albell__link" onClick={clearAlertLog}>Clear</button>}
              <button type="button" className={`albell__link ${settings ? 'is-on' : ''}`} aria-pressed={settings} onClick={() => setSettings((v) => !v)}><Icon name="settings" size={13} /> Settings</button>
            </span>
          </div>

          {settings ? (
            <div className="albell__settings">
              <Switch on={alerts.sound} label="Sound" hint={alerts.sound ? 'A chime rings in this tab, also in the background.' : 'Silent. Toasts and the tab count still show.'} onClick={alerts.toggleSound} />
              <Switch on={alerts.on} label="Desktop notifications" hint={desktopHint} onClick={alerts.toggle} disabled={!alerts.supported || blocked} />
              {pushLine && <p className="albell__push">{pushLine}</p>}
              <button type="button" className="btn btn--yellow btn--sm btn--block" onClick={() => testAlert(navigate)}>Send a test alert</button>
            </div>
          ) : log.length === 0 ? (
            <p className="albell__empty">Nothing yet. Comments, chat messages, approvals, tasks and due posts land here as they happen.</p>
          ) : (
            <ul className="allog">
              {log.map((e) => (
                <li key={e.id}>
                  <button type="button" className={`allog__row ${e.read ? '' : 'is-new'}`} onClick={() => openEntry(e)}>
                    <span className="allog__dot" aria-hidden="true" />
                    <span className="allog__text">
                      <span className="allog__title">{e.title}</span>
                      {e.body && <span className="allog__body">{e.body}</span>}
                      <span className="allog__when">{when(e.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
