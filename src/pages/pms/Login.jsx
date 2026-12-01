import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { DEV_ACCOUNTS } from '../../services/auth';
import './pms-theme.css';
import './Login.css';

function Login() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/pms';

  const [form, setForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(form.username, form.password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign in. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="pms-theme login">
      <div className="login__card">
        <header className="login__header">
          <img className="login__logo" src="/nirvanastays-mark.svg" alt="" aria-hidden="true" />
          <h1 className="login__title">Nirvana Stays</h1>
          <p className="login__subtitle">Property Management System</p>
        </header>

        <form className="login__form" onSubmit={handleSubmit} noValidate>
          <label className="login__field">
            <span>Username</span>
            <input
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              required
              autoFocus
              value={form.username}
              onChange={handleChange}
              disabled={submitting}
            />
          </label>

          <label className="login__field">
            <span>Password</span>
            <div className="login__password">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                required
                value={form.password}
                onChange={handleChange}
                disabled={submitting}
              />
              <button
                type="button"
                className="login__toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                disabled={submitting}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <p className="login__error" role="alert" aria-live="polite">
            {error}
          </p>

          <button type="submit" className="login__submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <footer className="login__footer">
          <p>Staff access only. Contact the administrator if you need an account.</p>
          {import.meta.env.DEV && (
            <div className="login__dev">
              <p>Dev: sign in as</p>
              <div className="login__dev-row">
                {DEV_ACCOUNTS.map((a) => (
                  <button type="button" key={a.username} className="login__dev-btn" disabled={submitting} onClick={async () => { setSubmitting(true); await login(a.username, a.password); navigate('/pms', { replace: true }); }}>
                    {a.name} <small>{a.roleLabel}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          <a href="https://nirvanastays.com" target="_blank" rel="noreferrer">nirvanastays.com &rarr;</a>
        </footer>
      </div>
    </div>
  );
}

export default Login;
