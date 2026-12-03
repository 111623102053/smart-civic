import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PublicLayout } from './components/PublicLayout';
import { RoleLayout } from './components/RoleLayout';
import { PageSpinner } from './components/ui/feedback';

const LandingPage = lazy(() => import('./pages/Landing'));
const PublicDashboardPage = lazy(() => import('./pages/PublicDashboard'));
const TrackComplaintPage = lazy(() => import('./pages/TrackComplaint'));
const HowItWorksPage = lazy(() => import('./pages/HowItWorks'));
const PrivacyPage = lazy(() => import('./pages/InfoPages').then((module) => ({ default: module.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/InfoPages').then((module) => ({ default: module.TermsPage })));
const AccessibilityPage = lazy(() => import('./pages/InfoPages').then((module) => ({ default: module.AccessibilityPage })));
const ContactPage = lazy(() => import('./pages/InfoPages').then((module) => ({ default: module.ContactPage })));
const LoginPage = lazy(() => import('./pages/Login'));
const RegisterPage = lazy(() => import('./pages/Register'));
const NotFoundPage = lazy(() => import('./pages/NotFound'));
const UnauthorizedPage = lazy(() => import('./pages/Unauthorized'));

const CitizenDashboard = lazy(() => import('./pages/citizen/CitizenDashboard'));
const NewComplaintPage = lazy(() => import('./pages/citizen/NewComplaint'));
const CitizenComplaintsPage = lazy(() => import('./pages/citizen/CitizenComplaints'));
const CitizenComplaintDetailPage = lazy(() => import('./pages/citizen/CitizenComplaintDetail'));
const CitizenProfilePage = lazy(() => import('./pages/citizen/CitizenProfile'));

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminComplaintsPage = lazy(() => import('./pages/admin/AdminComplaints'));
const AdminComplaintDetailPage = lazy(() => import('./pages/admin/AdminComplaintDetail'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsers'));
const AdminDepartmentsPage = lazy(() => import('./pages/admin/AdminDepartments'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalytics'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAudit'));

const OfficerDashboard = lazy(() => import('./pages/officer/OfficerDashboard'));
const OfficerComplaintsPage = lazy(() => import('./pages/officer/OfficerComplaints'));
const OfficerComplaintDetailPage = lazy(() => import('./pages/officer/OfficerComplaintDetail'));
const OfficerWorkersPage = lazy(() => import('./pages/officer/OfficerWorkers'));
const OfficerAnalyticsPage = lazy(() => import('./pages/officer/OfficerAnalytics'));

const WorkerDashboard = lazy(() => import('./pages/worker/WorkerDashboard'));
const WorkerTasksPage = lazy(() => import('./pages/worker/WorkerTasks'));
const WorkerTaskDetailPage = lazy(() => import('./pages/worker/WorkerTaskDetail'));
const WorkerProfilePage = lazy(() => import('./pages/worker/WorkerProfile'));

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <PageSpinner />;
  if (!user) return <LandingPage />;
  const home: Record<string, string> = {
    CITIZEN: '/citizen/dashboard',
    ADMIN: '/admin/dashboard',
    OFFICER: '/officer/dashboard',
    WORKER: '/worker/dashboard',
  };
  return <Navigate to={home[user.role] || '/'} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/public-dashboard" element={<PublicDashboardPage />} />
          <Route path="/track" element={<TrackComplaintPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/accessibility" element={<AccessibilityPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route path="/login/:role" element={<LoginPage />} />
        <Route path="/register/:role" element={<RegisterPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        <Route element={<ProtectedRoute roles={['CITIZEN']} />}>
          <Route element={<RoleLayout />}>
            <Route path="/citizen/dashboard" element={<CitizenDashboard />} />
            <Route path="/citizen/complaints" element={<CitizenComplaintsPage />} />
            <Route path="/citizen/complaints/new" element={<NewComplaintPage />} />
            <Route path="/citizen/complaints/:id" element={<CitizenComplaintDetailPage />} />
            <Route path="/citizen/profile" element={<CitizenProfilePage />} />
            <Route path="/citizen" element={<Navigate to="/citizen/dashboard" replace />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['ADMIN']} />}>
          <Route element={<RoleLayout />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/complaints" element={<AdminComplaintsPage />} />
            <Route path="/admin/complaints/:id" element={<AdminComplaintDetailPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/departments" element={<AdminDepartmentsPage />} />
            <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
            <Route path="/admin/audit" element={<AdminAuditPage />} />
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['OFFICER']} />}>
          <Route element={<RoleLayout />}>
            <Route path="/officer/dashboard" element={<OfficerDashboard />} />
            <Route path="/officer/complaints" element={<OfficerComplaintsPage />} />
            <Route path="/officer/complaints/:id" element={<OfficerComplaintDetailPage />} />
            <Route path="/officer/workers" element={<OfficerWorkersPage />} />
            <Route path="/officer/analytics" element={<OfficerAnalyticsPage />} />
            <Route path="/officer" element={<Navigate to="/officer/dashboard" replace />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['WORKER']} />}>
          <Route element={<RoleLayout />}>
            <Route path="/worker/dashboard" element={<WorkerDashboard />} />
            <Route path="/worker/tasks" element={<WorkerTasksPage />} />
            <Route path="/worker/tasks/:id" element={<WorkerTaskDetailPage />} />
            <Route path="/worker/profile" element={<WorkerProfilePage />} />
            <Route path="/worker" element={<Navigate to="/worker/dashboard" replace />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
