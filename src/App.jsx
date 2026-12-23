import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

import HomePage from './pages/HomePage';
import MenuPage from './pages/MenuPage';
import DonatePage from './pages/DonatePage';
import DonationStatusPage from './pages/DonationStatusPage';
import AdminLoginPage from './pages/AdminLoginPage';
import UserLoginPage from './pages/UserLoginPage';
import UserRegistrationPage from './pages/UserRegistrationPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import UserPortalPage from './pages/UserPortalPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import VolunteersPage from './pages/VolunteersPage';
import DonorsPage from './pages/DonorsPage';
import DonationsPage from './pages/DonationsPage';
import InventoryPage from './pages/InventoryPage';
import ReportsPage from './pages/ReportsPage';
import AdminSettingsPage from './pages/AdminSettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Pages */}
          <Route path="/" element={<HomePage />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route path="/donate" element={<DonatePage />} />
          <Route
            path="/donate/success"
            element={<DonationStatusPage expectedStatus="success" />}
          />
          <Route
            path="/donate/failed"
            element={<DonationStatusPage expectedStatus="failed" />}
          />
          <Route
            path="/donate/pending"
            element={<DonationStatusPage expectedStatus="pending" />}
          />
          <Route path="/login" element={<UserLoginPage />} />
          <Route path="/register" element={<UserRegistrationPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Authenticated User Dashboard */}
          <Route
            path="/user/dashboard"
            element={
              <ProtectedRoute requireStandardUser>
                <UserPortalPage />
              </ProtectedRoute>
            }
          />
          <Route path="/portal" element={<Navigate to="/user/dashboard" replace />} />

          {/* Role-Protected Admin Management & Reports Pages */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute requireAdmin>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/volunteers"
            element={
              <ProtectedRoute requireAdmin>
                <VolunteersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/donors"
            element={
              <ProtectedRoute requireAdmin>
                <DonorsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/donations"
            element={
              <ProtectedRoute requireAdmin>
                <DonationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/inventory"
            element={
              <ProtectedRoute requireAdmin>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute requireAdmin>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute requireAdmin>
                <AdminSettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
