import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import CandidateDashboard from './pages/CandidateDashboard';
import AdminDashboard from './pages/AdminDashboard';

function HomeRoute() {
  return <LandingPage />;
}

export default function App() {
  return (
    <div className="min-h-screen page-bg text-[#E6EDF7] flex flex-col">
      <Navbar />
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route
            path="/candidate"
            element={<Navigate to="/candidate/jobs" replace />}
          />
          <Route
            path="/candidate/jobs"
            element={<ProtectedRoute role="CANDIDATE"><CandidateDashboard view="jobs" /></ProtectedRoute>}
          />
          <Route
            path="/candidate/jobs/:jobId"
            element={<ProtectedRoute role="CANDIDATE"><CandidateDashboard view="details" /></ProtectedRoute>}
          />
          <Route
            path="/candidate/applications"
            element={<ProtectedRoute role="CANDIDATE"><CandidateDashboard view="applications" /></ProtectedRoute>}
          />
          <Route
            path="/admin"
            element={<Navigate to="/admin/dashboard" replace />}
          />
          <Route
            path="/admin/dashboard"
            element={<ProtectedRoute role="ADMIN"><AdminDashboard view="dashboard" /></ProtectedRoute>}
          />
          <Route
            path="/admin/jobs"
            element={<ProtectedRoute role="ADMIN"><AdminDashboard view="jobs" /></ProtectedRoute>}
          />
          <Route
            path="/admin/applicants"
            element={<ProtectedRoute role="ADMIN"><AdminDashboard view="applicants" /></ProtectedRoute>}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <Footer />
    </div>
  );
}
