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

const LoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const ForgotPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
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
const AdminAppReleasesPage = lazy(() =>
  import('../pages/AdminPages').then((m) => ({ default: m.AdminAppReleasesPage }))
);
const AdminAppControlPage = lazy(() =>
  import('../pages/AdminPages').then((m) => ({ default: m.AdminAppControlPage }))
);
const NotFoundPage = lazy(() => import('../pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <SiteConfigProvider>
          <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="login" element={<LoginPage />} />
              <Route path="forgot-password" element={<ForgotPasswordPage />} />
              <Route path="reset-password" element={<ResetPasswordPage />} />

              <Route element={<ProtectedAdminRoute />}>
                <Route element={<AdminLayout />}>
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
                  <Route path="app-control" element={<AdminAppControlPage />} />
                  <Route path="app-releases" element={<AdminAppReleasesPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                  <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                </Route>
              </Route>

              <Route path="admin" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
        </SiteConfigProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);
