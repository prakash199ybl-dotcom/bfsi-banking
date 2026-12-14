import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import AuthAside from '../components/AuthAside';
import { ErrorNote, Field, RiskSummary, Spinner } from '../components/ui';

const DEMO_PASSWORD = 'Demo@12345';
const DEMOS = [
  { name: 'Prakash Kumar', email: 'prakash@demo.in', role: 'Customer · verified' },
  { name: 'Neha Verma', email: 'neha@demo.in', role: 'Customer · verified' },
  { name: 'Rohan Mehta', email: 'rohan@demo.in', role: 'Customer · KYC pending' },
  { name: 'Riya Sharma', email: 'compliance@demo.in', role: 'Compliance desk' },
];

export default function Login() {
  const { user, signIn } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isTotp = challenge?.method === 'totp';

  if (user) return <Navigate to="/" replace />;

  async function submitLogin(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
        auth: false,
      });
      if (result.status === 'logged_in') {
        signIn(result);
        notify(result.device?.trusted ? 'Trusted device recognised.' : 'Signed in.', 'info', 'Welcome back');
        navigate('/', { replace: true });
        return;
      }
      setChallenge({
        email: email.trim(),
        emailMasked: result.email,
        method: result.method || 'email',
        risk: result.risk,
        demoOtp: result.demo_otp || '',
      });
      setCode('');
      setError('');
      notify(result.message || 'A verification code was sent to your email.', 'info', 'Extra verification');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/auth/verify-otp', {
        method: 'POST',
        body: { email: challenge.email, code: code.trim() },
        auth: false,
      });
      signIn(result);
      notify('Device verified and marked as trusted.', 'info', 'Signed in');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function useDemo(demo) {
    setEmail(demo.email);
    setPassword(DEMO_PASSWORD);
    setError('');
  }

  return (
    <div className="auth">
      <AuthAside
        title={
          <>
            Banking that reads
            <br />
            <em>the risk first.</em>
          </>
        }
        copy="A full-stack demo bank: adaptive sign-in, live fraud alerts, statements, KYC and split-wise payments — all running on simulated money."
        demo={
          <div className="auth-demo">
            <div className="caps">Demo accounts · password {DEMO_PASSWORD}</div>
            <div className="demo-grid">
              {DEMOS.map((demo) => (
                <button key={demo.email} type="button" className="demo-btn" onClick={() => useDemo(demo)}>
                  <b>{demo.name}</b>
                  {demo.role}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <section className="auth-right">
        <div className="auth-form">
          <Link to="/login" className="auth-mobile-brand">
            <span className="brand-mark">₹</span>
            BFSI Ledger
          </Link>

          {challenge ? (
            <>
              <h2>{isTotp ? 'Two-factor check' : "Verify it's you"}</h2>
              {isTotp ? (
                <p className="sub">
                  Your sign-in scored high on risk. Enter the 6-digit code from your authenticator app, or one of your
                  recovery codes.
                </p>
              ) : (
                <p className="sub">
                  Your sign-in scored high on risk. Enter the 6-digit code sent to{' '}
                  <span className="otp-email">{challenge.emailMasked || challenge.email}</span>.
                </p>
              )}

              <RiskSummary risk={challenge.risk} />

              <form onSubmit={submitOtp}>
                <ErrorNote>{error}</ErrorNote>
                <Field label={isTotp ? 'Authenticator or recovery code' : 'Verification code'} htmlFor="otp" required>
                  <input
                    id="otp"
                    className={`input code-input ${isTotp ? 'wide-code' : ''}`}
                    inputMode={isTotp ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                    maxLength={isTotp ? 11 : 6}
                    value={code}
                    onChange={(event) => {
                      const raw = event.target.value.toUpperCase();
                      if (isTotp) {
                        setCode(raw.replace(/[^A-Z0-9-]/g, '').slice(0, 11));
                      } else {
                        setCode(raw.replace(/\D/g, '').slice(0, 6));
                      }
                    }}
                    placeholder="000000"
                  />
                </Field>
                {challenge.demoOtp ? (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <span>
                      Demo account: use verification code <strong>{challenge.demoOtp}</strong>
                      {isTotp ? ' or the current code from your authenticator app.' : '.'}
                    </span>
                  </div>
                ) : isTotp ? (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <span>
                      Open Google Authenticator, Authy or any TOTP app, then type the current 6-digit code. Lost your
                      phone? Enter one of the recovery codes you saved when turning on two-factor.
                    </span>
                  </div>
                ) : (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <span>
                      Check your email for the code. If SMTP is not configured, it is printed in the backend
                      terminal — look for “verification code is …”.
                    </span>
                  </div>
                )}
                <button type="submit" className="btn paper-dark block" disabled={busy || code.length < 6}>
                  {busy ? <Spinner label="Verifying" /> : 'Verify and continue'}
                </button>
              </form>

              <div className="auth-switch">
                <button
                  type="button"
                  className="btn link"
                  onClick={() => {
                    setChallenge(null);
                    setCode('');
                    setError('');
                  }}
                >
                  Start over with another account
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>Sign in</h2>
              <p className="sub">Use a demo account or your own registration.</p>

              <form onSubmit={submitLogin}>
                <ErrorNote>{error}</ErrorNote>
                <Field label="Email" htmlFor="login-email" required>
                  <input
                    id="login-email"
                    className="input"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </Field>
                <Field label="Password" htmlFor="login-password" required>
                  <input
                    id="login-password"
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </Field>
                <button type="submit" className="btn paper-dark block" disabled={busy}>
                  {busy ? <Spinner label="Checking" /> : 'Continue'}
                </button>
              </form>

              <div className="auth-switch">
                New here? <Link to="/register">Open a demo account</Link>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
