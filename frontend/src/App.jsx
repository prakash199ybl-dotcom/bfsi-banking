import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { FullLoader } from './components/ui';
import AppShell from './components/AppShell';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Transfers from './pages/Transfers';
import Beneficiaries from './pages/Beneficiaries';
import Scheduled from './pages/Scheduled';
import Statements from './pages/Statements';
import Analytics from './pages/Analytics';
import Notifications from './pages/Notifications';
import Splits from './pages/Splits';
import SplitDetail from './pages/SplitDetail';
import Profile from './pages/Profile';
import Security from './pages/Security';
import Kyc from './pages/Kyc';
import Compliance from './pages/Compliance';
import PublicSplit from './pages/PublicSplit';
import NotFound from './pages/NotFound';

function ProtectedShell() {
  const { user, booting } = useAuth();
  if (booting) {
    return (
      <div className="auth-loading">
        <FullLoader />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return (
    <SocketProvider>
      <AppShell />
    </SocketProvider>
  );
}

function RequireRole({ role, children }) {
  const { user } = useAuth();
  if (!user || user.role !== role) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/split/:token" element={<PublicSplit />} />

      <Route element={<ProtectedShell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/transactions" element={<Transactions />} />
        <Route path="/transfers" element={<Transfers />} />
        <Route path="/beneficiaries" element={<Beneficiaries />} />
        <Route path="/scheduled" element={<Scheduled />} />
        <Route path="/statements" element={<Statements />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/split-wise" element={<Splits />} />
        <Route path="/split-wise/:id" element={<SplitDetail />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/security" element={<Security />} />
        <Route path="/kyc" element={<Kyc />} />
        <Route
          path="/compliance"
          element={
            <RequireRole role="compliance">
              <Compliance />
            </RequireRole>
          }
        />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
