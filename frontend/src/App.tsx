import { FarmerRegistrationPage } from './pages/FarmerRegistrationPage';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminFarmersPage } from './pages/AdminFarmersPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import './App.css';

export function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  if (path === '/register') {
    return <FarmerRegistrationPage />;
  }
  if (path === '/login') return <LoginPage />;
  if (path === '/admin/users') return <AdminUsersPage />;
  if (path === '/admin/farmers') return <AdminFarmersPage />;
  if (path === '/admin/change-password') return <ChangePasswordPage />;
  if (path === '/access-denied') return <AccessDeniedPage />;
  if (path === '/') {
    window.location.replace('/login');
    return null;
  }
  if (path === '/admin/dashboard') return <AdminDashboardPage />;
  window.location.replace('/admin/dashboard');
  return null;
}

export default App;
