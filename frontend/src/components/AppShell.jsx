import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './icons';
import { Badge } from './ui';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import { initials, timeAgo } from '../lib/format';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/', end: true, icon: 'home', label: 'Dashboard' },
      { to: '/analytics', icon: 'chart', label: 'Analytics' },
    ],
  },
  {
    label: 'Money',
    items: [
      { to: '/transfers', icon: 'transfer', label: 'Transfers' },
      { to: '/transactions', icon: 'receipt', label: 'Transactions' },
      { to: '/beneficiaries', icon: 'users', label: 'Beneficiaries' },
      { to: '/scheduled', icon: 'calendar', label: 'Scheduled' },
      { to: '/statements', icon: 'file', label: 'Statements' },
    ],
  },
  {
    label: 'Sharing',
    items: [{ to: '/split-wise', icon: 'split', label: 'Split-wise' }],
  },
  {
    label: 'Account',
    items: [
      { to: '/notifications', icon: 'bell', label: 'Notifications', badge: true },
      { to: '/profile', icon: 'user', label: 'Profile' },
      { to: '/security', icon: 'shield', label: 'Security' },
      { to: '/kyc', icon: 'idcard', label: 'KYC' },
    ],
  },
];

const TITLES = [
  ['/transactions', 'Transactions'],
  ['/transfers', 'Transfers'],
  ['/beneficiaries', 'Beneficiaries'],
  ['/scheduled', 'Scheduled transfers'],
  ['/statements', 'Statements'],
  ['/split-wise', 'Split-wise'],
  ['/notifications', 'Notifications'],
  ['/profile', 'Profile'],
  ['/security', 'Security'],
  ['/kyc', 'KYC verification'],
  ['/analytics', 'Analytics'],
  ['/compliance', 'Compliance desk'],
];

export default function AppShell() {
  const { user, signOut } = useAuth();
  const { lastEvent } = useSocket();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const lastHandled = useRef(0);

  const refreshUnread = () => {
    api('/notifications/unread-count')
      .then((data) => setUnread(data.unread || 0))
      .catch(() => {});
  };

  useEffect(() => {
    refreshUnread();
    const handler = () => refreshUnread();
    window.addEventListener('bfsi:refresh-badges', handler);
    return () => window.removeEventListener('bfsi:refresh-badges', handler);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!lastEvent || lastEvent.at === lastHandled.current) return;
    lastHandled.current = lastEvent.at;
    const payload = lastEvent.payload || {};

    if (lastEvent.type === 'notification:new') {
      setUnread((value) => value + 1);
      const tone = payload.type === 'fraud' ? 'danger' : payload.type === 'security' ? 'warning' : 'info';
      notify(payload.body, tone, payload.title);
    } else if (lastEvent.type === 'fraud:blocked') {
      notify(`A transfer of ₹${Number(payload.amount || 0).toLocaleString('en-IN')} to ${payload.to || 'the payee'} was blocked.`, 'danger', 'Fraud alert');
    } else if (lastEvent.type === 'session:anomaly') {
      notify('A new sign-in was detected for your account.', 'warning', 'Security alert');
    }
  }, [lastEvent, notify]);

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  const navGroups = [...NAV_GROUPS];
  if (user?.role === 'compliance') {
    navGroups.push({
      label: 'Operations',
      items: [{ to: '/compliance', icon: 'ledger', label: 'Compliance desk' }],
    });
  }

  const sectionTitle =
    TITLES.find(([path]) => location.pathname === path || location.pathname.startsWith(`${path}/`))?.[1] ||
    (location.pathname === '/' ? 'Dashboard' : 'BFSI Ledger');

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <Link to="/" className="brand">
          <span className="brand-mark">₹</span>
          <span>
            <span className="brand-name">BFSI Ledger</span>
            <span className="brand-sub">demo bank</span>
          </span>
        </Link>

        <nav className="nav-scroll">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon name={item.icon} size={17} />
                  <span>{item.label}</span>
                  {item.badge && unread > 0 && <span className="nav-badge">{unread > 9 ? '9+' : unread}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="demo-note">
            <Icon name="info" size={13} />
            <span>Simulated money. No real payments, KYC or credit.</span>
          </div>
          <div className="user-chip">
            <span className="avatar">{initials(user?.name)}</span>
            <span className="user-meta">
              <strong>{user?.name || 'Customer'}</strong>
              <span>{user?.role === 'compliance' ? 'Compliance officer' : 'Customer'}</span>
            </span>
            <button type="button" className="icon-btn" onClick={handleSignOut} aria-label="Sign out" title="Sign out">
              <Icon name="logout" size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)} />

      <div className="shell-main">
        <header className="topbar">
          <button type="button" className="icon-btn mobile-only" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Icon name="menu" size={20} />
          </button>
          <div className="topbar-title">{sectionTitle}</div>
          {user?.kyc_status !== 'verified' && (
            <Link to="/kyc" className="topbar-pill">
              <Icon name="idcard" size={13} />
              KYC {user?.kyc_status || 'pending'}
            </Link>
          )}
          <div className="topbar-spacer" />
          <Link to="/notifications" className="icon-btn bell" aria-label={`${unread} unread notifications`}>
            <Icon name="bell" size={19} />
            {unread > 0 && <span className="bell-dot">{unread > 9 ? '9+' : unread}</span>}
          </Link>
          <Link to="/profile" className="topbar-user">
            <span className="avatar small">{initials(user?.name)}</span>
            <span className="topbar-user-name">{user?.name?.split(' ')[0] || 'Account'}</span>
          </Link>
        </header>

        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
