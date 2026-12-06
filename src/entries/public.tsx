import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import '../index.css';
import { AuthProvider } from '../contexts/AuthContext';
import { SiteConfigProvider } from '../contexts/SiteConfigContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { PageLoader } from '../components/PageLoader';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ProtectedAdminRoute } from '../components/ProtectedAdminRoute';
import { getAccountsUrl, getAdminUrl, isProductionHost } from '../lib/domains';

const MainLayout = lazy(() =>
  import('../layouts/MainLayout').then((m) => ({ default: m.MainLayout }))
);
const HomePage = lazy(() =>
  import('../pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const TournamentsPage = lazy(() =>
  import('../pages/TournamentsPage').then((m) => ({ default: m.TournamentsPage }))
);
const TournamentDetailPage = lazy(() =>
  import('../pages/TournamentDetailPage').then((m) => ({ default: m.TournamentDetailPage }))
);
const MembershipPage = lazy(() =>
  import('../pages/MembershipPage').then((m) => ({ default: m.MembershipPage }))
);
const AcademyPage = lazy(() =>
  import('../pages/AcademyPage').then((m) => ({ default: m.AcademyPage }))
);
const AboutPage = lazy(() =>
  import('../pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('../pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const DownloadAppPage = lazy(() =>
  import('../pages/DownloadAppPage').then((m) => ({ default: m.DownloadAppPage }))
);
const VerifyPortalPage = lazy(() =>
  import('../pages/VerifyPortalPage').then((m) => ({ default: m.VerifyPortalPage }))
);
const PastEventsPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.PastEventsPage }))
);
const CoachesPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.CoachesPage }))
);
const RankingsPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.RankingsPage }))
);
const NewsPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.NewsPage }))
);
const GalleryPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.GalleryPage }))
);
const CommunityPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.CommunityPage }))
);
const SponsorshipPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.SponsorshipPage }))
);
const FaqPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.FaqPage }))
);
const TermsPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('../pages/PublicExtraPages').then((m) => ({ default: m.PrivacyPage }))
);
const BlogListPage = lazy(() =>
  import('../pages/BlogPages').then((m) => ({ default: m.BlogListPage }))
);
const BlogDetailPage = lazy(() =>
  import('../pages/BlogPages').then((m) => ({ default: m.BlogDetailPage }))
);
const RegionalTournamentsPage = lazy(() =>
  import('../pages/SeoLandingPages').then((m) => ({ default: m.RegionalTournamentsPage }))
);
const LearnChessPage = lazy(() =>
  import('../pages/SeoLandingPages').then((m) => ({ default: m.LearnChessPage }))
);
const CkcIdInfoPage = lazy(() =>
  import('../pages/SeoLandingPages').then((m) => ({ default: m.CkcIdInfoPage }))
);
const ResultsDirectoryPage = lazy(() =>
  import('../pages/SeoLandingPages').then((m) => ({ default: m.ResultsDirectoryPage }))
);
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

// Local-dev fallbacks for auth/profile/admin when not on *.chessknightclub.in
const LoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
const ProfilePage = lazy(() => import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminLayout = lazy(() => import('../layouts/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminOverviewPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminOverviewPage })));
const AdminPlayersPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminPlayersPage })));
const AdminTeamPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminTeamPage })));
const AdminFinancePage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminFinancePage })));
const AdminTournamentsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminTournamentsPage })));
const AdminRegistrationsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminRegistrationsPage })));
const AdminResultsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminResultsPage })));
const AdminAcademyPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminAcademyPage })));
const AdminInquiriesPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminInquiriesPage })));
const AdminAnnouncementsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminAnnouncementsPage })));
const AdminEmailCenterPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminEmailCenterPage })));
const AdminCmsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminCmsPage })));
const AdminReportsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminReportsPage })));
const AdminSettingsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminSettingsPage })));
const AdminAuditLogsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminAuditLogsPage })));
const AdminMarketingPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminMarketingPage })));
const AdminNotificationsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminNotificationsPage })));
const AdminAnalyticsPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminAnalyticsPage })));
const AdminBlogPage = lazy(() => import('../pages/AdminPages').then((m) => ({ default: m.AdminBlogPage })));

function ExternalRedirect({ to }: { to: string }) {
  if (typeof window !== 'undefined') {
    window.location.replace(to);
  }
  return <PageLoader />;
}

const prod = isProductionHost();
const isVerifyHost =
  typeof window !== 'undefined' && window.location.hostname.startsWith('verify.');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <SiteConfigProvider>
          <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route element={<MainLayout />}>
                <Route index element={isVerifyHost ? <VerifyPortalPage /> : <HomePage />} />
                <Route path="verify" element={<VerifyPortalPage />} />
                <Route path="about" element={<AboutPage />} />
                <Route path="events" element={<TournamentsPage />} />
                <Route path="tournaments" element={<TournamentsPage />} />
                <Route path="tournaments/:id" element={<TournamentDetailPage />} />
                <Route path="chess-tournaments" element={<RegionalTournamentsPage region="india" />} />
                <Route path="chess-tournaments/uttar-pradesh" element={<RegionalTournamentsPage region="uttar-pradesh" />} />
                <Route path="chess-tournaments/firozabad" element={<RegionalTournamentsPage region="firozabad" />} />
                <Route path="chess-tournaments/shikohabad" element={<RegionalTournamentsPage region="shikohabad" />} />
                <Route path="past-events" element={<PastEventsPage />} />
                <Route path="results" element={<ResultsDirectoryPage />} />
                <Route path="academy" element={<AcademyPage />} />
                <Route path="chess-academy" element={<AcademyPage />} />
                <Route path="learn-chess" element={<LearnChessPage />} />
                <Route path="ckc-id" element={<CkcIdInfoPage />} />
                <Route path="coaches" element={<CoachesPage />} />
                <Route path="rankings" element={<RankingsPage />} />
                <Route path="players" element={<RankingsPage />} />
                <Route path="news" element={<NewsPage />} />
                <Route path="blog" element={<BlogListPage />} />
                <Route path="blog/:slug" element={<BlogDetailPage />} />
                <Route path="gallery" element={<GalleryPage />} />
                <Route path="community" element={<CommunityPage />} />
                <Route path="sponsorship" element={<SponsorshipPage />} />
                <Route path="partnerships" element={<SponsorshipPage />} />
                <Route path="contact" element={<ContactPage />} />
                <Route path="faq" element={<FaqPage />} />
                <Route path="terms" element={<TermsPage />} />
                <Route path="privacy" element={<PrivacyPage />} />
                <Route path="membership" element={<MembershipPage />} />
                <Route path="download-app" element={<DownloadAppPage />} />
                <Route path="app" element={<DownloadAppPage />} />
                <Route path="player-id" element={<Navigate to="/membership" replace />} />
                <Route path="home" element={<Navigate to="/" replace />} />

                {/* Account routes: redirect to accounts.chessknightclub.in in prod */}
                <Route path="login" element={prod ? <ExternalRedirect to={getAccountsUrl('/login')} /> : <LoginPage />} />
                <Route path="register" element={prod ? <ExternalRedirect to={getAccountsUrl('/register')} /> : <RegisterPage />} />
                <Route path="forgot-password" element={prod ? <ExternalRedirect to={getAccountsUrl('/forgot-password')} /> : <ForgotPasswordPage />} />
                <Route path="reset-password" element={prod ? <ExternalRedirect to={getAccountsUrl('/reset-password')} /> : <ResetPasswordPage />} />
                <Route path="profile" element={prod ? <ExternalRedirect to={getAccountsUrl('/dashboard')} /> : <ProfilePage />} />

                <Route path="*" element={<NotFoundPage />} />
              </Route>

              {/* Admin fallback in local dev; redirects to admin.chessknightclub.in in prod */}
              {prod ? (
                <Route path="admin/*" element={<ExternalRedirect to={getAdminUrl('/')} />} />
              ) : (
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
                    <Route path="blog" element={<AdminBlogPage />} />
                    <Route path="marketing" element={<AdminMarketingPage />} />
                    <Route path="notifications" element={<AdminNotificationsPage />} />
                    <Route path="analytics" element={<AdminAnalyticsPage />} />
                    <Route path="reports" element={<AdminReportsPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                    <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  </Route>
                </Route>
              )}
            </Routes>
          </Suspense>
          </ErrorBoundary>
        </SiteConfigProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);
