import { useState } from 'react';
import Icon from '../Icon/Icon';
import { useInstall, promptInstall } from '../../../services/install';
import './InstallBanner.css';

/*
 * "Install Nirvana" on phones. Chrome on Android offers its own prompt once it
 * has checked the manifest and service worker; until then (and always on iPhone)
 * the button shows the two taps instead, so there is always a way in. Dismissed
 * for a week with the x. Hidden once the app runs from the home screen.
 */
const KEY = 'nirvana:install-dismissed';
const WEEK = 7 * 86400000;
const dismissedRecently = () => { try { return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < WEEK; } catch { return false; } };

/** The taps for this phone, when the browser has no native prompt. */
export function InstallSteps({ ios }) {
  return ios ? (
    <ol className="inst__steps">
      <li>Tap <strong>Share</strong> (the square with the arrow: bottom bar in Safari, top right in Chrome).</li>
      <li>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
    </ol>
  ) : (
    <ol className="inst__steps">
      <li>Tap the <strong>⋮</strong> menu at the top right of Chrome.</li>
      <li>Choose <strong>Add to Home screen</strong> (or <strong>Install app</strong>), then <strong>Install</strong>.</li>
    </ol>
  );
}

export default function InstallBanner() {
  const install = useInstall();
  const [hidden, setHidden] = useState(dismissedRecently);
  const [steps, setSteps] = useState(false);
  if (!install.available || hidden) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode */ } setHidden(true); };
  const go = async () => {
    if (install.canPrompt) {
      const r = await promptInstall();
      if (r === 'accepted') setHidden(true);
      else if (r === 'unavailable') setSteps(true);
      return;
    }
    setSteps((v) => !v);
  };
  return (
    <aside className="inst" role="region" aria-label="Install the app">
      <div className="inst__row">
        <img className="inst__icon" src="/icons/icon-192.png" alt="" width="40" height="40" />
        <div className="inst__main">
          <div className="inst__title">Install Nirvana</div>
          <div className="inst__sub">Opens full screen from your home screen, with the same icon as the tab.</div>
        </div>
        <button type="button" className="btn btn--sm inst__go" onClick={go}><Icon name="download" size={13} /> Install</button>
        <button type="button" className="inst__x" aria-label="Not now" onClick={dismiss}><Icon name="x" size={14} /></button>
      </div>
      {steps && <InstallSteps ios={install.ios} />}
    </aside>
  );
}
