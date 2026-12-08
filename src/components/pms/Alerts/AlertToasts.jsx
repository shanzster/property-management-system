import { useNavigate } from 'react-router-dom';
import Icon from '../Icon/Icon';
import { useToasts, dismissToast } from '../../../services/alerts';
import './Alerts.css';

/**
 * The in-app alert stack: one card per event (comment, message, approval, due
 * post), top right on desktop, above the tab bar on phones. Clicking a card
 * opens what it is about; the × dismisses it; cards fade on their own.
 */
export default function AlertToasts() {
  const toasts = useToasts();
  const navigate = useNavigate();
  if (!toasts.length) return null;
  const open = (t) => {
    dismissToast(t.id);
    if (!t.to) return;
    if (/^https?:/.test(t.to)) window.open(t.to, '_blank', 'noopener');
    else navigate(t.to);
  };
  return (
    <div className="altoasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="altoast">
          <button type="button" className="altoast__main" onClick={() => open(t)}>
            <span className="altoast__title">{t.title}</span>
            {t.body && <span className="altoast__body">{t.body}</span>}
          </button>
          <button type="button" className="altoast__x" aria-label="Dismiss" onClick={() => dismissToast(t.id)}><Icon name="x" size={14} /></button>
        </div>
      ))}
    </div>
  );
}
