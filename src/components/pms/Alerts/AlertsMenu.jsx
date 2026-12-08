import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../Icon/Icon';
import { testAlert } from '../../../services/alerts';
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

/**
 * The bell in the top bar. Opens a small menu: the chime switch, the desktop
 * notification switch (asks the browser for permission), a line on push to
 * this device, and a test button that fires every layer that is on.
 * `alerts` is useAlerts(); `badge` lights the dot for unread chat / waiting posts.
 */
export default function AlertsMenu({ alerts, badge }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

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

  return (
    <div className="albell" ref={box}>
      <button type="button" className={`top__icon ${lit ? 'is-on' : ''}`} aria-label="Alerts" aria-haspopup="dialog" aria-expanded={open} title="Alerts: sound, desktop notifications, test" onClick={() => setOpen((v) => !v)}>
        <Icon name="bell" size={17} />
        {badge && <span className="top__badge" />}
      </button>
      {open && (
        <div className="albell__menu" role="dialog" aria-label="Alerts">
          <div className="albell__head">
            <strong>Alerts</strong>
            <span>Comments, chat messages, approvals, tasks and due posts, while the PMS is open in any tab.</span>
          </div>
          <Switch on={alerts.sound} label="Sound" hint={alerts.sound ? 'A chime rings in this tab, also in the background.' : 'Silent. Toasts and the tab count still show.'} onClick={alerts.toggleSound} />
          <Switch on={alerts.on} label="Desktop notifications" hint={desktopHint} onClick={alerts.toggle} disabled={!alerts.supported || blocked} />
          {pushLine && <p className="albell__push">{pushLine}</p>}
          <button type="button" className="btn btn--yellow btn--sm btn--block" onClick={() => testAlert(navigate)}>Send a test alert</button>
        </div>
      )}
    </div>
  );
}
