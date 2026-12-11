import { Navigate, Route, Routes, useLocation, Link } from 'react-router-dom';
import { useAuth, homeFor } from './auth.jsx';
import { PublicLayout } from './components/Layout.jsx';
import { Spinner, ToastProvider } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import { Relocation, Residence, Vacancies } from './pages/Services.jsx';
import Programs from './pages/Programs.jsx';
import ProgramDetail from './pages/ProgramDetail.jsx';
import Assessment from './pages/Assessment.jsx';
import Contact from './pages/Contact.jsx';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth.jsx';
import { DashboardLayout, DashboardHome, Profile } from './pages/dashboard/Dashboard.jsx';
import NewApplication from './pages/dashboard/NewApplication.jsx';
import ApplicationView from './pages/dashboard/ApplicationView.jsx';
import { AdminLayout, AdminOverview } from './pages/admin/AdminHome.jsx';
import AdminTeam from './pages/admin/AdminTeam.jsx';
import { WorkspaceLayout, Today, Team } from './pages/workspace/Workspace.jsx';
import Cases from './pages/workspace/Cases.jsx';
import CaseView from './pages/workspace/CaseView.jsx';
import TasksPage from './pages/workspace/Tasks.jsx';
import Leads from './pages/workspace/Leads.jsx';
import { AdminLeads, AdminClients, AdminAssessments } from './pages/admin/AdminLists.jsx';
import AdminPrograms from './pages/admin/AdminPrograms.jsx';
import AdminEmails from './pages/admin/AdminEmails.jsx';

function Guard({ role, children }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user === undefined) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  // Admins can open every area; employees get the workspace; clients get their portal.
  if (role === 'admin' && user.role !== 'admin') return <Navigate to={homeFor(user)} replace />;
  if (role === 'staff' && user.role === 'client') return <Navigate to="/dashboard" replace />;
  if (role === 'client' && user.role === 'staff') return <Navigate to="/workspace" replace />;
  return children;
}

function NotFound() {
  return <div className="narrow section center"><h1>Page not found</h1><p className="muted">The page you’re looking for has moved or never existed.</p><Link className="btn" to="/">Go home</Link></div>;
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="relocation" element={<Relocation />} />
          <Route path="residence" element={<Residence />} />
          <Route path="vacancies" element={<Vacancies />} />
          <Route path="programs" element={<Programs />} />
          <Route path="programs/:slug" element={<ProgramDetail />} />
          <Route path="assessment" element={<Assessment />} />
          <Route path="services" element={<Navigate to="/#services" replace />} />
          <Route path="contact" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="dashboard" element={<Guard role="client"><DashboardLayout /></Guard>}>
          <Route index element={<DashboardHome />} />
          <Route path="new" element={<NewApplication />} />
          <Route path="applications/:id" element={<ApplicationView />} />
          <Route path="applications/:id/:section" element={<ApplicationView />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="workspace" element={<Guard role="staff"><WorkspaceLayout /></Guard>}>
          <Route index element={<Today />} />
          <Route path="cases" element={<Cases />} />
          <Route path="cases/:id" element={<CaseView />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="leads" element={<Leads />} />
          <Route path="team" element={<Team />} />
          <Route path="profile" element={<Profile staff />} />
        </Route>
        <Route path="admin" element={<Guard role="admin"><AdminLayout /></Guard>}>
          <Route index element={<AdminOverview />} />
          <Route path="applications" element={<Cases base="/admin/applications" all />} />
          <Route path="applications/:id" element={<CaseView base="/admin/applications" backLabel="Applications" />} />
          <Route path="team" element={<AdminTeam />} />
          <Route path="leads" element={<AdminLeads />} />
          <Route path="clients" element={<AdminClients />} />
          <Route path="assessments" element={<AdminAssessments />} />
          <Route path="programs" element={<AdminPrograms />} />
          <Route path="emails" element={<AdminEmails />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}
