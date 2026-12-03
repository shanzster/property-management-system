/**
 * Change my password: a drawer from the key button in the sidebar foot (and the
 * phone's More sheet). Checks the current password, saves the new one in
 * Firestore `accounts/<username>` so it works on every device. No Firebase Auth
 * on purpose: an internal tool for four people, see src/services/auth.js.
 */
import { useState } from 'react';
import Icon from '../Icon/Icon';
import { changePassword } from '../../../services/auth';
import "./ChangePassword.css";

export default function ChangePassword({ user, onClose }) {
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const ready = f.current && f.next.length >= 6 && f.next === f.again;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await changePassword(user.username, f.current, f.next);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Change password">
        <div className="drawer__head">
          <div>
            <div className="eyebrow">{user?.name} · {user?.roleLabel}</div>
            <h2 className="drawer__title">Change password</h2>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        {done ? (
          <div className="drawer__body">
            <div className="chip chip--green" style={{ alignSelf: 'flex-start' }}><Icon name="check" size={11} strokeWidth={3} /> Saved</div>
            <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.5 }}>Your new password works on every device from now on. You stay signed in here.</p>
            <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
              <button type="button" className="btn" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <form className="drawer__body" onSubmit={submit}>
            <label className="pw-field">
              <span className="eyebrow">Current password</span>
              <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={f.current} onChange={set('current')} autoFocus disabled={busy} />
            </label>
            <label className="pw-field">
              <span className="eyebrow">New password</span>
              <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.next} onChange={set('next')} disabled={busy} placeholder="At least 6 characters" />
            </label>
            <label className="pw-field">
              <span className="eyebrow">New password again</span>
              <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.again} onChange={set('again')} disabled={busy} />
            </label>
            <label className="hstack" style={{ fontSize: '0.8rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
            </label>
            {f.again && f.next !== f.again && <div className="muted" style={{ fontSize: '0.76rem' }}>The two new passwords do not match.</div>}
            {error && <div className="chip chip--coral" style={{ alignSelf: 'flex-start' }}>{error}</div>}
            <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
              <button type="button" className="btn btn--light" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" className="btn" disabled={!ready || busy}>{busy ? 'Saving…' : 'Save new password'}</button>
            </div>
          </form>
        )}
      </aside>
    </>
  );
}
