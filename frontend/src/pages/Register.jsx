import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import AuthAside from '../components/AuthAside';
import { ErrorNote, Field, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { inr } from '../lib/format';

export default function Register() {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  if (user) return <Navigate to="/" replace />;

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (form.password !== form.confirm) {
      setError('Passwords do not match');
      return;
    }
    if (form.password.length < 8) {
      setError('Use at least 8 characters for the password');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('/auth/register', {
        method: 'POST',
        auth: false,
        body: {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || undefined,
          password: form.password,
        },
      });
      setCreated(result);
      notify('Account created with a fresh savings account.', 'info', 'Welcome to BFSI Ledger');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <AuthAside
        title={
          <>
            Open a ledger
            <br />
            <em>in seconds.</em>
          </>
        }
        copy="Every new customer gets a savings account with simulated funds, a trusted-device registry and a security dashboard from the first sign-in."
        demo={
          <div className="auth-demo">
            <div className="caps">Heads up</div>
            <p className="small" style={{ color: 'rgba(157, 179, 170, 0.85)', marginTop: 6 }}>
              New sign-ins from an unrecognised device trigger an email OTP in the demo. The code is printed in the
              backend terminal, never sent to a real inbox.
            </p>
          </div>
        }
      />

      <section className="auth-right">
        <div className="auth-form">
          <Link to="/login" className="auth-mobile-brand">
            <span className="brand-mark">₹</span>
            BFSI Ledger
          </Link>

          {created ? (
            <div className="auth-success">
              <div className="big-check">
                <Icon name="check" size={26} />
              </div>
              <h2>Account ready</h2>
              <p className="sub">Your savings account has been opened with {inr(0)}.</p>

              <div className="doc-preview" style={{ textAlign: 'left', margin: '0 0 18px' }}>
                <div className="doc-label">Savings account</div>
                <div className="doc-name mono">{created.account?.account_number}</div>
                <div className="tiny muted" style={{ marginTop: 4 }}>
                  {created.user?.email} · opening balance {inr(created.account?.balance || 0)}
                </div>
              </div>

              <button
                type="button"
                className="btn paper-dark block"
                onClick={() => navigate('/login', { state: { email: created.user?.email } })}
              >
                Continue to sign in
              </button>
            </div>
          ) : (
            <>
              <h2>Open a demo account</h2>
              <p className="sub">No documents, no real money — just a ledger you can explore.</p>

              <form onSubmit={submit}>
                <ErrorNote>{error}</ErrorNote>
                <Field label="Full name" htmlFor="reg-name" required>
                  <input
                    id="reg-name"
                    className="input"
                    value={form.name}
                    onChange={(event) => update('name', event.target.value)}
                    placeholder="Your full name"
                    minLength={2}
                    maxLength={120}
                    required
                  />
                </Field>
                <Field label="Email" htmlFor="reg-email" required>
                  <input
                    id="reg-email"
                    className="input"
                    type="email"
                    value={form.email}
                    onChange={(event) => update('email', event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </Field>
                <div className="form-grid">
                  <Field label="Phone" htmlFor="reg-phone" hint="Optional">
                    <input
                      id="reg-phone"
                      className="input"
                      value={form.phone}
                      onChange={(event) => update('phone', event.target.value)}
                      placeholder="98765 00000"
                    />
                  </Field>
                  <Field label="Password" htmlFor="reg-password" required>
                    <input
                      id="reg-password"
                      className="input"
                      type="password"
                      value={form.password}
                      onChange={(event) => update('password', event.target.value)}
                      placeholder="At least 8 characters"
                      minLength={8}
                      required
                    />
                  </Field>
                  <Field label="Confirm password" htmlFor="reg-confirm" required>
                    <input
                      id="reg-confirm"
                      className="input"
                      type="password"
                      value={form.confirm}
                      onChange={(event) => update('confirm', event.target.value)}
                      placeholder="Repeat password"
                      required
                    />
                  </Field>
                </div>

                <button type="submit" className="btn paper-dark block" disabled={busy}>
                  {busy ? <Spinner label="Opening account" /> : 'Create account'}
                </button>
              </form>

              <div className="auth-switch">
                Already have an account? <Link to="/login">Sign in</Link>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
