import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import Login from './pages/pms/Login';
import PmsLayout from './pages/pms/PmsLayout';
import Dashboard from './pages/pms/Dashboard';
import Schedule from './pages/pms/Schedule';
import Reservations from './pages/pms/Reservations';
import Turnovers from './pages/pms/Turnovers';
import GuestInbox from './pages/pms/GuestInbox';
import Approvals from './pages/pms/Approvals';
import Incidents from './pages/pms/Incidents';
import Properties from './pages/pms/Properties';
import SocialCalendar from './pages/pms/SocialCalendar';
import Campaigns from './pages/pms/Campaigns';
import SocialInbox from './pages/pms/SocialInbox';
import Ads from './pages/pms/Ads';
import Crm from './pages/pms/Crm';
import Tasks from './pages/pms/Tasks';
import Library from './pages/pms/Library';
import Finance from './pages/pms/Finance';
import EmailTriage from './pages/pms/EmailTriage';
import Settings from './pages/pms/Settings';
import Newsletter from './pages/pms/Newsletter';
import Website from './pages/pms/Website';
import EmailMarketing from './pages/pms/EmailMarketing';
import Globe from './pages/pms/Globe';
import HomeDetail from './pages/pms/HomeDetail';
import TeamChat from './pages/pms/TeamChat';
import Bookings from './pages/pms/Bookings';
import PmsNotFound from './pages/pms/PmsNotFound';
import PostReview from './pages/pms/PostReview';
import PublicReview from './pages/pms/PublicReview';
import AskSops from './pages/pms/AskSops';
import Timesheet from './pages/pms/Timesheet';
import Notebook from './pages/pms/Notebook';
import FeedGrid from './pages/pms/FeedGrid';
import Reports from './pages/pms/Reports';
import SocialAnalytics from './pages/pms/SocialAnalytics';
import BusinessBrain from './pages/pms/BusinessBrain';
import Agenda from './pages/pms/Agenda';
import Shift from './pages/pms/Shift';

/**
 * Nirvana Stays PMS. This is an internal management system, not a customer
 * site: there is no landing page. `/` goes straight to the command center
 * (or the login page when nobody is signed in). The guest-facing site lives
 * on Webflow at nirvanastays.com.
 */
function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/pms" replace />} />
      <Route path="/pms/login" element={<Login />} />
      {/* A post's review page for someone without a PMS account; the link carries the post's key. */}
      <Route path="/review/:id" element={<PublicReview />} />
      {/* The live shift widget: who is covering operations and who is on call for escalations. One link, no sign-in. */}
      <Route path="/shift" element={<Shift />} />
      <Route
        path="/pms"
        element={
          <ProtectedRoute>
            <PmsLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="schedule" element={<Schedule />} />
        <Route path="agenda" element={<Agenda />} />
        <Route path="reservations" element={<Reservations />} />
        <Route path="turnovers" element={<Turnovers />} />
        <Route path="guests" element={<GuestInbox />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="incidents" element={<Incidents />} />
        <Route path="properties" element={<Properties />} />
        <Route path="social" element={<SocialCalendar />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="social-inbox" element={<SocialInbox />} />
        <Route path="ads" element={<Ads />} />
        <Route path="crm" element={<Crm />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="library" element={<Library />} />
        <Route path="ask" element={<AskSops />} />
        <Route path="time" element={<Timesheet />} />
        <Route path="notebook" element={<Notebook />} />
        <Route path="feed" element={<FeedGrid />} />
        <Route path="reports" element={<Reports />} />
        <Route path="analytics" element={<SocialAnalytics />} />
        <Route path="brain" element={<BusinessBrain />} />
        <Route path="finance" element={<Finance />} />
        <Route path="email" element={<EmailTriage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="newsletter" element={<Newsletter />} />
        <Route path="website" element={<Website />} />
        <Route path="email-marketing" element={<EmailMarketing />} />
        <Route path="globe" element={<Globe />} />
        <Route path="homes" element={<Navigate to="/pms/homes/a22" replace />} />
        <Route path="homes/:id" element={<HomeDetail />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="review/:id" element={<PostReview />} />
        <Route path="chat" element={<TeamChat />} />
        <Route path="chat/:channel" element={<TeamChat />} />
        <Route path="*" element={<PmsNotFound />} />
      </Route>
      {/* Any old public URL (/listings, /about, /contact) lands in the PMS. */}
      <Route path="*" element={<Navigate to="/pms" replace />} />
    </Routes>
  );
}

export default App;
