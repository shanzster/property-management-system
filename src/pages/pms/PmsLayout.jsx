import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import DevSwitch from '../../components/pms/DevSwitch/DevSwitch';
import StatusStrip from '../../components/pms/StatusStrip/StatusStrip';
import { useAuth } from '../../context/AuthContext';
import { navFor, canOpen, isCeo, SCOPES_BY_ROLE, ROLES, QUICK_BY_ROLE, TABS_BY_ROLE } from '../../data/roles';
import { personFor, scorecard } from '../../data/scorecards';
import { memberFor } from '../../data/team';
import { startPresence, useUnread } from '../../data/chatStore';
import { useSocialPosts, awaitingApproval } from '../../data/socialStore';
import { useShifts } from '../../data/timeStore';
import { useAlerts, useAlertWatcher } from '../../services/alerts';
import { usePublishStatus } from '../../services/publish';
import { useInstall, promptInstall } from '../../services/install';
import { APPROVAL_QUEUE } from '../../data/ops';
import { useIncidents, openIncidents } from '../../data/incidentStore';
import { useGuestInbox, useNewGuestMessages } from '../../services/guestInbox';
import { show as showAlert } from '../../services/alerts';
import ChangePassword from '../../components/pms/ChangePassword/ChangePassword';
import './pms-theme.css';
import './PmsLayout.css';
import './cc.css';

function initials(name = '') {
  return name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}

/** 'dark' (default console skin) or 'cream' (the earlier warm look). Set from the dev switcher. */
function readSkin() {
  try {
    return localStorage.getItem('nirvana:pms-skin') === 'cream' ? 'cream' : 'dark';
  } catch {
    return 'dark';
  }
}

/** Shell for every signed-in PMS page: ink sidebar, search top bar, content. Navigation is per role. */
function PmsLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = user?.role ?? 'ceo';
  const nav = navFor(role);
  const scopes = SCOPES_BY_ROLE[role] ?? SCOPES_BY_ROLE.ceo;
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [scope, setScope] = useState(scopes[0]);
  const [query, setQuery] = useState('');
  const [skin, setSkin] = useState(readSkin);
  const [iosHelp, setIosHelp] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const install = useInstall();
  const me = memberFor(user);
  const unread = useUnread(me);
  const waitingPosts = awaitingApproval(useSocialPosts()).length;
  const onShift = useShifts().filter((s) => !s.outAt).length;
  const openInc = openIncidents(useIncidents()).length;
  // Kim's guest inbox polls Hospitable every minute while she is signed in; a new guest message rings the desktop.
  const guestInbox = useGuestInbox(role === 'ops');
  useNewGuestMessages(role === 'ops' ? (fresh) => {
    const m = fresh[0];
    showAlert(fresh.length === 1 ? `${m.name} wrote (${m.conversation.code})` : `${fresh.length} new guest messages`, (m.body || 'Sent a photo').slice(0, 140), `/pms/guests?stay=${m.conversation.id}`, navigate, 'guest-msg');
  } : null);

  // Slack-style presence: a heartbeat while the PMS is open, so the team sees who is active.
  useEffect(() => startPresence(memberFor(user)), [user?.username]); // eslint-disable-line react-hooks/exhaustive-deps
  // Polling the publisher from the layout matters on Vercel: there is no background loop there,
  // and a due post goes out when any open PMS tab asks for this status. So the site being open is enough.
  const pub = usePublishStatus();
  useAlertWatcher(me, navigate, pub.publishers);
  const alerts = useAlerts();

  useEffect(() => {
    setDrawer(false);
  }, [location.pathname]);

  // The phone's "More" sheet: Escape closes it and the page behind it stops scrolling.
  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawer]);

  useEffect(() => {
    const onSkin = (e) => setSkin(e.detail);
    window.addEventListener('nirvana:skin', onSkin);
    return () => window.removeEventListener('nirvana:skin', onSkin);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/pms/login', { replace: true });
  };

  // Route gate: a role can only open the pages in its own navigation.
  if (!canOpen(role, location.pathname)) {
    return <Navigate to="/pms" replace />;
  }

  const accountTo = isCeo(user) ? '/pms/settings' : '/pms/scorecard';
  const alertTitle = !alerts.supported ? 'This browser cannot show desktop notifications'
    : alerts.permission === 'denied' ? 'Notifications are blocked for this site. Allow them in the browser site settings.'
      : alerts.on ? 'Desktop alerts on: new chat messages, approvals and posts that are due pop up while the PMS is open in any tab. Click to turn off.'
        : 'Turn on desktop alerts for chat messages and approvals. No Firebase Cloud Messaging needed; works while a PMS tab is open.';
  const quick = QUICK_BY_ROLE[role] ?? QUICK_BY_ROLE.ceo;
  const tabs = TABS_BY_ROLE[role] ?? TABS_BY_ROLE.ceo;
  const countFor = (it) => (it.live === 'chat' ? unread.total : it.live === 'approvals' ? APPROVAL_QUEUE.length + waitingPosts : it.live === 'time' ? onShift : it.live === 'incidents' ? (openInc || undefined) : it.live === 'guests' ? (guestInbox.unanswered || undefined) : it.count);
  const toneFor = (it) => (it.live === 'chat' ? (unread.mentions ? 'coral' : 'yellow') : it.tone);
  const personId = personFor(user);
  const weekCard = personId ? scorecard(personId, 0) : null;
  const week = weekCard && !weekCard.empty ? weekCard : null;

  return (
    <div className={`pms-theme shell ${collapsed ? 'shell--collapsed' : ''} ${drawer ? 'shell--drawer' : ''}`} data-skin={skin}>
      <div className="shell__frame">
        <aside className="side" id="pms-more" aria-label="PMS navigation">
          <button
            type="button"
            className="side__toggle"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            onClick={() => setCollapsed((v) => !v)}
          >
            <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={14} strokeWidth={2.5} />
          </button>

          <Link to="/pms" className="side__brand" aria-label="Nirvana Stays">
            <img className="side__brand-mark" src="/nirvanastays-mark.svg" alt="" />
            <span className="side__brand-text">
              <span className="side__brand-name">nirvana</span>
              <span className="side__brand-caption">Command center</span>
            </span>
          </Link>

          <Link to={quick.to} className="side__quick" title={quick.label}>
            <Icon name="plus" size={15} strokeWidth={2.6} />
            <span className="side__quick-label">{quick.label}</span>
          </Link>

          <nav className="side__nav">
            {nav.map((g) => (
              <div key={g.group} className="side__group">
                <div className="side__group-label">{g.group}</div>
                {g.items.map((it) => {
                  const count = countFor(it);
                  const tone = toneFor(it);
                  return (
                  <NavLink
                    key={it.to + it.label}
                    to={it.to}
                    end={it.end}
                    className={({ isActive }) => `side__link ${isActive ? 'is-active' : ''}`}
                    title={it.label}
                  >
                    <span className="side__link-icon"><Icon name={it.icon} size={16} /></span>
                    <span className="side__link-label">{it.label}</span>
                    {count ? <span className={`side__count ${tone ? `side__count--${tone}` : ''}`}>{count}</span> : null}
                  </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>

          {install.available && (
            <button
              type="button"
              className="side__install"
              onClick={async () => {
                if (install.canPrompt) {
                  const r = await promptInstall();
                  if (r === 'accepted') setDrawer(false);
                } else {
                  setIosHelp((v) => !v);
                }
              }}
              aria-expanded={install.ios ? iosHelp : undefined}
              title="Put the PMS on your home screen or desktop. It opens full screen, without the browser bar."
            >
              <span className="side__link-icon"><Icon name="download" size={15} /></span>
              <span className="side__install-main">
                <span className="side__install-label">Install app</span>
                <span className="side__install-sub">{install.ios ? 'Add to Home Screen' : 'Home screen, full screen'}</span>
              </span>
            </button>
          )}
          {install.available && install.ios && iosHelp && (
            <ol className="side__ios">
              <li>Tap <strong>Share</strong> in Safari (the square with the arrow).</li>
              <li>Choose <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong>. Nirvana opens like an app.</li>
            </ol>
          )}

          <div className="side__foot">
            <Link to={accountTo} className="side__user" title={week ? 'Open my scorecard' : 'Settings'}>
              <span className={`avatar avatar--${ROLES[role]?.tone ?? 'beige'}`}>{initials(user?.name)}</span>
              <span className="side__user-main">
                <span className="side__user-name">{user?.name}</span>
                <span className="side__user-role">{user?.roleLabel}</span>
              </span>
              {week && (
                <span className={`side__grade side__grade--${week.grade.tone}`} title={`${week.grade.label} this week`}>{week.score}</span>
              )}
            </Link>
            <button type="button" className="side__logout" onClick={() => setPwOpen(true)} aria-label="Change password" title="Change password">
              <Icon name="key" size={15} />
            </button>
            <button type="button" className="side__logout" onClick={handleLogout} aria-label="Log out" title="Log out">
              <Icon name="logout" size={15} />
            </button>
          </div>
        </aside>

        {pwOpen && <ChangePassword user={user} onClose={() => setPwOpen(false)} />}
        {drawer && <button type="button" className="shell__scrim" aria-label="Close navigation" onClick={() => setDrawer(false)} />}

        <div className="shell__body">
          <header className="top">
            <Link to="/pms" className="top__brand" aria-label="Nirvana Stays home"><img src="/nirvanastays-mark.svg" alt="" /></Link>

            <form className="top__search" role="search" onSubmit={(e) => e.preventDefault()}>
              <div className="top__search-field">
                <Icon name="search" size={15} strokeWidth={2.2} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search"
                  aria-label={`Search ${scope}`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <span className="top__search-in">In:</span>
                <div className="top__scopes">
                  {scopes.map((s) => (
                    <button
                      type="button"
                      key={s}
                      className={`top__scope ${scope === s ? 'is-active' : ''}`}
                      onClick={() => setScope(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </form>

            <StatusStrip />

            <div className="top__tools">
              <Link to={accountTo} className="top__icon" aria-label="Account" title={`${user?.name} · ${user?.roleLabel}`}>
                <span className="top__initials">{initials(user?.name)}</span>
              </Link>
              <button type="button" className={`top__icon ${alerts.on ? 'is-on' : ''}`} aria-label={alerts.on ? 'Turn desktop alerts off' : 'Turn desktop alerts on'} aria-pressed={alerts.on} title={alertTitle} onClick={alerts.toggle} disabled={!alerts.supported || alerts.permission === 'denied'}>
                <Icon name="bell" size={17} />
                {(unread.total > 0 || waitingPosts > 0) && <span className="top__badge" />}
              </button>
              {isCeo(user) && (
                <Link to="/pms/settings" className="top__icon" aria-label="Settings">
                  <Icon name="settings" size={17} />
                </Link>
              )}
            </div>
          </header>

          <main className="shell__main">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Phone: the bottom bar replaces the sidebar. Four pages per role, then More. */}
      <nav className="tabbar" aria-label="Main">
        {tabs.map((it) => {
          const count = countFor(it);
          const tone = toneFor(it) ?? 'yellow';
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) => `tabbar__item ${isActive && !drawer ? 'is-active' : ''}`}
              onClick={() => setDrawer(false)}
            >
              <span className="tabbar__icon">
                <Icon name={it.icon} size={21} />
                {count ? <span className={`tabbar__badge tabbar__badge--${tone}`}>{count > 99 ? '99+' : count}</span> : null}
              </span>
              <span className="tabbar__label">{it.short ?? it.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          className={`tabbar__item ${drawer ? 'is-active' : ''}`}
          aria-expanded={drawer}
          aria-controls="pms-more"
          onClick={() => setDrawer((v) => !v)}
        >
          <span className="tabbar__icon"><Icon name={drawer ? 'x' : 'more'} size={21} /></span>
          <span className="tabbar__label">{drawer ? 'Close' : 'More'}</span>
        </button>
      </nav>
      <DevSwitch />
    </div>
  );
}

export default PmsLayout;
