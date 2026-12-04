import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from './components/PageLoader';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedAdminRoute } from './components/ProtectedAdminRoute';

// ─── Lazy-loaded public pages ─────────────────────────────────────────────
const MainLayout = lazy(() =>
  import('./layouts/MainLayout').then((m) => ({ default: m.MainLayout }))
);
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const TournamentsPage = lazy(() =>
  import('./pages/TournamentsPage').then((m) => ({ default: m.TournamentsPage }))
);
const TournamentDetailPage = lazy(() =>
  import('./pages/TournamentDetailPage').then((m) => ({ default: m.TournamentDetailPage }))
);
const MembershipPage = lazy(() =>
  import('./pages/MembershipPage').then((m) => ({ default: m.MembershipPage }))
);
const AcademyPage = lazy(() =>
  import('./pages/AcademyPage').then((m) => ({ default: m.AcademyPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const DownloadAppPage = lazy(() =>
  import('./pages/DownloadAppPage').then((m) => ({ default: m.DownloadAppPage }))
);
const LoginPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

// ─── Lazy-loaded admin layout & pages ─────────────────────────────────────
const AdminLayout = lazy(() =>
  import('./layouts/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminOverviewPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminPlayersPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminPlayersPage }))
);
const AdminTeamPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminTeamPage }))
);
const AdminFinancePage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminFinancePage }))
);
const AdminTournamentsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminTournamentsPage }))
);
const AdminRegistrationsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminRegistrationsPage }))
);
const AdminResultsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminResultsPage }))
);
const AdminAcademyPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminAcademyPage }))
);
const AdminInquiriesPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminInquiriesPage }))
);
const AdminAnnouncementsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminAnnouncementsPage }))
);
const AdminEmailCenterPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminEmailCenterPage }))
);
const AdminCmsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminCmsPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminAppReleasesPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminAppReleasesPage }))
);
const AdminAppControlPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminAppControlPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.AdminAuditLogsPage }))
);

export default function App() {
  return (
    <ErrorBoundary>
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* ── Public routes inside MainLayout ── */}
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />
          <Route path="tournaments" element={<TournamentsPage />} />
          <Route path="tournaments/:id" element={<TournamentDetailPage />} />
          <Route path="membership" element={<MembershipPage />} />
          <Route path="download-app" element={<DownloadAppPage />} />
          <Route path="app" element={<DownloadAppPage />} />
          <Route path="academy" element={<AcademyPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="profile" element={<ProfilePage />} />
          {/* Alias old hash-link paths used in the CMS nav */}
          <Route path="home" element={<Navigate to="/" replace />} />
          <Route path="player-id" element={<Navigate to="/membership" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* ── Protected Admin routes inside AdminLayout ── */}
        <Route element={<ProtectedAdminRoute />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="players" element={<AdminPlayersPage />} />
            <Route path="users" element={<AdminPlayersPage />} />
            <Route path="team" element={<AdminTeamPage />} />
            <Route path="finance" element={<AdminFinancePage />} />
            <Route path="tournaments" element={<AdminTournamentsPage />} />
            <Route path="registrations" element={<AdminRegistrationsPage />} />
            <Route path="results" element={<AdminResultsPage />} />
            <Route path="academy" element={<AdminAcademyPage />} />
            <Route path="inquiries" element={<AdminInquiriesPage />} />
            <Route path="announcements" element={<AdminAnnouncementsPage />} />
            <Route path="email-center" element={<AdminEmailCenterPage />} />
            <Route path="emails" element={<AdminEmailCenterPage />} />
            <Route path="cms" element={<AdminCmsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="app-control" element={<AdminAppControlPage />} />
            <Route path="app-releases" element={<AdminAppReleasesPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
    </ErrorBoundary>
  );
}
