import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { DEV_ACCOUNTS } from '../../services/auth';
import { PH_ZONE, zoneOf, fmtTimeIn, partsIn, fmtDateIn } from '../../utils/zones';
import './pms-theme.css';
import InstallBanner from '../../components/pms/InstallBanner/InstallBanner';
import './Login.css';

const A22 = '/brand/a22/photos';

/** The lodge as it looks right now in Bethel: daylight, twilight, or the lit house at night. */
function sceneFor(hour) {
  if (hour >= 7 && hour < 16) return { src: `${A22}/exterior-day.jpg`, label: hour < 12 ? 'The lodge this morning' : 'The lodge this afternoon' };
  return { src: `${A22}/exterior-twilight.jpg`, label: hour < 20 ? 'The lodge at twilight' : 'The lodge, lights on' };
}

function greetingFor(hour) {
  if (hour < 5) return 'Still up?';
  if (hour < 12) return 'Good morning.';
  if (hour < 17) return 'Good afternoon.';
  return 'Good evening.';
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Login() {
  const { isAuthenticated, login, loginAs } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/pms';

  const [form, setForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const now = useClock();

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const bethel = zoneOf('a22');
  const sedona = zoneOf('samaya');
  const bethelHour = partsIn(now, bethel).h;
  const scene = sceneFor(bethelHour);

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
      {/* ---------- The lodge, live ---------- */}
      <section className="login__scene" aria-label="Altitude 22 right now">
        <img className="login__photo" src={scene.src} alt="" />
        <div className="login__shade" />

        <div className="login__brand">
          <img className="login__logo" src="/nirvanastays-mark.svg" alt="" />
          <span className="login__brand-text">
            <span className="login__brand-name">nirvana</span>
            <span className="login__brand-caption">Command center</span>
          </span>
        </div>

        <div className="login__scene-foot">
          <p className="login__greeting">{greetingFor(bethelHour)}</p>
          <p className="login__scene-line">
            It is {fmtTimeIn(now, bethel)} in Bethel, {fmtDateIn(now, bethel, { weekday: 'long' })}. {scene.label}.
          </p>
          <div className="login__clocks" aria-label="Clocks">
            <span className="login__clock login__clock--a22"><span className="login__clock-zone">Bethel</span>{fmtTimeIn(now, bethel)}</span>
            <span className="login__clock login__clock--samaya"><span className="login__clock-zone">Sedona</span>{fmtTimeIn(now, sedona)}</span>
            <span className="login__clock"><span className="login__clock-zone">PH</span>{fmtTimeIn(now, PH_ZONE)}</span>
          </div>
        </div>
      </section>

      {/* ---------- Sign in ---------- */}
      <section className="login__panel">
        <div className="login__card">
          <InstallBanner />
          <header className="login__header">
            <span className="login__eyebrow">Staff sign in</span>
            <h1 className="login__title">Welcome back</h1>
            <p className="login__subtitle">Calendar, campaigns, bookings and the team, in one place.</p>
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
                placeholder="your first name"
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
                  placeholder="••••••••"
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

            <p className={`login__error ${error ? 'is-on' : ''}`} role="alert" aria-live="polite">
              {error}
            </p>

            <button type="submit" className="login__submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
              {!submitting && <span className="login__submit-arrow" aria-hidden="true">→</span>}
            </button>
          </form>

          <footer className="login__footer">
            <p>Staff access only. Ask Yash or Khush for an account.</p>
            {import.meta.env.DEV && (
              <div className="login__dev">
                <p>Dev: sign in as</p>
                <div className="login__dev-row">
                  {DEV_ACCOUNTS.map((a) => (
                    <button type="button" key={a.username} className="login__dev-btn" disabled={submitting} onClick={async () => { setSubmitting(true); await loginAs(a.username); navigate('/pms', { replace: true }); }}>
                      {a.name} <small>{a.roleLabel}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <a href="https://nirvanastays.com" target="_blank" rel="noreferrer">nirvanastays.com &rarr;</a>
          </footer>
        </div>
      </section>
    </div>
  );
}

export default Login;
