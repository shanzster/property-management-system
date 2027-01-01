import { useEffect, useState, useRef } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import DevSwitch from '../../components/pms/DevSwitch/DevSwitch';
import StatusStrip from '../../components/pms/StatusStrip/StatusStrip';
import { useAuth } from '../../context/AuthContext';
import { navFor, canOpen, isCeo, SCOPES_BY_ROLE, ROLES, QUICK_BY_ROLE, TABS_BY_ROLE } from '../../data/roles';
import { memberFor } from '../../data/team';
import { startPresence, useUnread } from '../../data/chatStore';
import { useSocialPosts, awaitingApproval } from '../../data/socialStore';
import { useEmailApprovals, awaitingEmailApproval } from '../../data/emailApprovalStore';
import { useShifts } from '../../data/timeStore';
import { useAlerts, useAlertWatcher } from '../../services/alerts';
import { usePublishStatus } from '../../services/publish';
import { useInstall, promptInstall, reloadApp } from '../../services/install';
import { useIncidents, openIncidents } from '../../data/incidentStore';
import { useGuestInbox, useNewGuestMessages } from '../../services/guestInbox';
import { isLate, LATE_HOURS } from '../../utils/guestTopics';
import { show as showAlert } from '../../services/alerts';
import AlertsMenu from '../../components/pms/Alerts/AlertsMenu';
import AlertToasts from '../../components/pms/Alerts/AlertToasts';
import ChangePassword from '../../components/pms/ChangePassword/ChangePassword';
import Search from '../../components/pms/Search/Search';
import InstallBanner, { InstallSteps } from '../../components/pms/InstallBanner/InstallBanner';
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
  const [skin, setSkin] = useState(readSkin);
  const [iosHelp, setIosHelp] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const install = useInstall();
  const me = memberFor(user);
  const unread = useUnread(me);
  const waitingPosts = awaitingApproval(useSocialPosts()).length + awaitingEmailApproval(useEmailApprovals()).length;
  const onShift = useShifts().filter((s) => !s.outAt).length;
  const openInc = openIncidents(useIncidents()).length;
  // Kim's guest inbox polls Hospitable every minute while she is signed in; a new guest message rings the desktop.
  const answersGuests = role === 'ops' || role === 'marketing';
  const guestInbox = useGuestInbox(answersGuests);
  useNewGuestMessages(answersGuests ? (fresh) => {
    const m = fresh[0];
    showAlert(fresh.length === 1 ? `${m.name} wrote (${m.conversation.code})` : `${fresh.length} new guest messages`, (m.body || 'Sent a photo').slice(0, 140), `/pms/guests?stay=${m.conversation.id}`, navigate, 'guest-msg');
  } : null);
  // A guest still waiting after 12 hours rings once, for whoever answers guests.
  const lateRung = useRef(new Set());
  useEffect(() => {
    if (!answersGuests) return;
    guestInbox.conversations.filter((c) => isLate(c) && !lateRung.current.has(c.id)).forEach((c) => {
      lateRung.current.add(c.id);
      showAlert(`${c.guest} has waited ${LATE_HOURS} hours (${c.code})`, (c.last?.body || '').slice(0, 140), `/pms/guests?stay=${c.id}`, navigate, 'guest-late');
    });
  }, [answersGuests, guestInbox.conversations, navigate]);

  // Slack-style presence: a heartbeat while the PMS is open, so the team sees who is active.
  useEffect(() => startPresence(memberFor(user)), [user?.username]); // eslint-disable-line react-hooks/exhaustive-deps
  // Polling the publisher from the layout matters on Vercel: there is no background loop there,
  // and a due post goes out when any open PMS tab asks for this status. So the site being open is enough.
  const pub = usePublishStatus();
  useAlertWatcher(me, navigate, pub.publishers);
  const alerts = useAlerts(me);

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

  const accountTo = isCeo(user) ? '/pms/settings' : '/pms/time';
  const quick = QUICK_BY_ROLE[role] ?? QUICK_BY_ROLE.ceo;
  const tabs = TABS_BY_ROLE[role] ?? TABS_BY_ROLE.ceo;
  const countFor = (it) => (it.live === 'chat' ? unread.total : it.live === 'approvals' ? (waitingPosts || undefined) : it.live === 'time' ? onShift : it.live === 'incidents' ? (openInc || undefined) : it.live === 'guests' ? (guestInbox.unanswered || undefined) : it.count);
  const toneFor = (it) => (it.live === 'chat' ? (unread.mentions ? 'coral' : 'yellow') : it.tone);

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
              aria-expanded={install.canPrompt ? undefined : iosHelp}
              title="Put the PMS on your home screen or desktop. It opens full screen, without the browser bar."
            >
              <span className="side__link-icon"><Icon name="download" size={15} /></span>
              <span className="side__install-main">
                <span className="side__install-label">Install app</span>
                <span className="side__install-sub">{install.ios ? 'Add to Home Screen' : 'Home screen, same icon, full screen'}</span>
              </span>
            </button>
          )}
          {install.available && !install.canPrompt && iosHelp && (
            <div className="side__ios"><InstallSteps ios={install.ios} /></div>
          )}

          <div className="side__foot">
            <Link to={accountTo} className="side__user" title={isCeo(user) ? 'Settings' : 'My timesheet'}>
              <span className={`avatar avatar--${ROLES[role]?.tone ?? 'beige'}`}>{initials(user?.name)}</span>
              <span className="side__user-main">
                <span className="side__user-name">{user?.name}</span>
                <span className="side__user-role">{user?.roleLabel}</span>
              </span>
            </Link>
            {install.installed && (
              <button type="button" className="side__logout" onClick={reloadApp} aria-label="Reload the app" title="Reload the app and pick up the latest version">
                <Icon name="refresh" size={15} />
              </button>
            )}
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

            <Search role={role} scopes={scopes} />

            <StatusStrip />

            <div className="top__tools">
              {install.installed && (
                <button type="button" className="top__icon" aria-label="Reload the app" title="Reload the app and pick up the latest version" onClick={reloadApp}>
                  <Icon name="refresh" size={17} />
                </button>
              )}
              <Link to={accountTo} className="top__icon" aria-label="Account" title={`${user?.name} · ${user?.roleLabel}`}>
                <span className="top__initials">{initials(user?.name)}</span>
              </Link>
              <AlertsMenu alerts={alerts} badge={unread.total > 0 || waitingPosts > 0} />
              {isCeo(user) && (
                <Link to="/pms/settings" className="top__icon" aria-label="Settings">
                  <Icon name="settings" size={17} />
                </Link>
              )}
            </div>
          </header>

          <main className="shell__main">
            <InstallBanner />
            <Outlet />
          </main>
          <AlertToasts />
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
