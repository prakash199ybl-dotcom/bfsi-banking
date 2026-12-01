import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Icon } from '../components/icons';

export default function NotFound() {
  const { user } = useAuth();
  const home = user ? '/' : '/login';

  return (
    <div className="public-wrap">
      <Link to={home} className="public-brand">
        <span className="brand-mark">₹</span>
        BFSI Ledger
      </Link>
      <div className="public-kicker">Error 404</div>

      <div className="public-card" style={{ textAlign: 'center' }}>
        <span className="kyc-ico" style={{ margin: '0 auto 12px' }}>
          <Icon name="alert" size={24} />
        </span>
        <h1 className="public-title" style={{ marginTop: 0 }}>
          Page not found
        </h1>
        <p className="small" style={{ color: 'var(--ink-soft)' }}>
          That ledger page does not exist. It may have moved, or the link is mistyped.
        </p>
        <div className="row wrap" style={{ gap: 8, justifyContent: 'center', marginTop: 18 }}>
          <Link to={home} className="btn paper-dark">
            {user ? 'Back to dashboard' : 'Sign in'}
          </Link>
          {!user && (
            <Link to="/register" className="btn paper-ghost">
              Open an account
            </Link>
          )}
        </div>
      </div>

      <div className="public-foot">
        A simulated banking demo. No real money moves here.
      </div>
    </div>
  );
}
