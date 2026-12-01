import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, initials, inr, maskAccount } from '../lib/format';
import {
  Badge,
  ErrorNote,
  Field,
  FullLoader,
  PageHeader,
  Panel,
  Spinner,
  StatusBadge,
} from '../components/ui';
import { Icon } from '../components/icons';

export default function Profile() {
  const { user, setUser, signOut } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [details, setDetails] = useState({ name: '', phone: '' });
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState('');

  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '', revoke: true });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    let alive = true;
    api('/profile')
      .then((data) => {
        if (!alive) return;
        setProfile(data);
        setDetails({ name: data.user.name || '', phone: data.user.phone || '' });
      })
      .catch((err) => notify(err.message, 'danger', 'Profile'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [notify]);

  if (loading || !profile) return <FullLoader label="Opening your profile…" />;

  const accounts = profile.accounts || [];
  const member = profile.user;

  async function saveDetails(event) {
    event.preventDefault();
    setSavingDetails(true);
    setDetailsError('');
    try {
      const result = await api('/profile', {
        method: 'PATCH',
        body: { name: details.name.trim(), phone: details.phone.trim() || null },
      });
      setProfile((current) => ({ ...current, user: result.user }));
      setUser(result.user);
      notify('Profile details updated.', 'info', 'Saved');
    } catch (err) {
      setDetailsError(err.message);
    } finally {
      setSavingDetails(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    if (passwords.next !== passwords.confirm) {
      setPasswordError('New passwords do not match');
      return;
    }
    if (passwords.next.length < 8) {
      setPasswordError('Use at least 8 characters');
      return;
    }
    setSavingPassword(true);
    setPasswordError('');
    try {
      const result = await api('/profile/change-password', {
        method: 'POST',
        body: {
          current_password: passwords.current,
          new_password: passwords.next,
          revoke_other_sessions: passwords.revoke,
        },
      });
      setPasswords({ current: '', next: '', confirm: '', revoke: true });
      notify(
        result.other_sessions_revoked > 0
          ? `Password changed and ${result.other_sessions_revoked} other session(s) signed out.`
          : 'Password changed.',
        'info',
        'Security'
      );
    } catch (err) {
      setPasswordError(err.message);
    } finally {
      setSavingPassword(false);
    }
  }

  async function revokeOthers() {
    setRevoking(true);
    try {
      const result = await api('/security/logout-others', { method: 'POST' });
      notify(`${result.other_sessions_revoked} other session(s) signed out.`, 'info', 'Sessions revoked');
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setRevoking(false);
    }
  }

  async function signOutNow() {
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Account"
        title="Profile"
        subtitle="Your identity as the bank sees it — plus the keys to your session."
        actions={
          <button type="button" className="btn ghost" onClick={signOutNow}>
            <Icon name="logout" size={15} />
            Sign out
          </button>
        }
      />

      <div className="grid grid-2-1">
        <div className="stack-lg">
          <Panel>
            <div className="row wrap" style={{ gap: 16 }}>
              <span className="avatar" style={{ width: 58, height: 58, fontSize: 18 }}>
                {initials(member.name)}
              </span>
              <div className="grow">
                <div className="page-title" style={{ fontSize: 26 }}>{member.name}</div>
                <div className="small muted">{member.email}</div>
                <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                  <Badge tone={member.role === 'compliance' ? 'brass' : 'muted'}>
                    {member.role === 'compliance' ? 'Compliance officer' : 'Customer'}
                  </Badge>
                  <StatusBadge kind="kyc" status={member.kyc_status} />
                  <Badge tone="muted">{accounts.length} account(s)</Badge>
                </div>
              </div>
            </div>

            <div className="divider" />

            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">Phone</span>
                <span className="kv-val">{member.phone || 'Not added'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Member since</span>
                <span className="kv-val">{fmtDate(member.created_at)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Unread notifications</span>
                <span className="kv-val">{profile.unread_notifications}</span>
              </div>
            </div>
          </Panel>

          <Panel title="Your accounts" subtitle="Opened automatically with your profile" padded={false}>
            <div style={{ padding: '8px 22px 14px' }}>
              {accounts.map((account) => (
                <div key={account.id} className="account-row">
                  <div>
                    <div className="tx-desc">{account.account_type} account</div>
                    <div className="tx-meta mono">{maskAccount(account.account_number)}</div>
                  </div>
                  <div className="right">
                    <div className="amount-credit">{inr(account.balance)}</div>
                    <Link to="/statements" className="btn link">
                      Statement
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="stack-lg">
          <Panel title="Edit details" subtitle="Name and phone only">
            <form onSubmit={saveDetails}>
              <ErrorNote>{detailsError}</ErrorNote>
              <Field label="Full name" htmlFor="profile-name" required>
                <input
                  id="profile-name"
                  className="input"
                  value={details.name}
                  minLength={2}
                  maxLength={120}
                  onChange={(event) => setDetails({ ...details, name: event.target.value })}
                  required
                />
              </Field>
              <Field label="Phone" htmlFor="profile-phone" hint="7–20 characters, digits and + - allowed">
                <input
                  id="profile-phone"
                  className="input"
                  value={details.phone}
                  onChange={(event) => setDetails({ ...details, phone: event.target.value })}
                  placeholder="98765 00000"
                />
              </Field>
              <button type="submit" className="btn paper-dark" disabled={savingDetails}>
                {savingDetails ? <Spinner label="Saving" /> : 'Save changes'}
              </button>
            </form>
          </Panel>

          <Panel title="Change password" subtitle="The current session stays active">
            <form onSubmit={changePassword}>
              <ErrorNote>{passwordError}</ErrorNote>
              <Field label="Current password" htmlFor="pw-current" required>
                <input
                  id="pw-current"
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={passwords.current}
                  onChange={(event) => setPasswords({ ...passwords, current: event.target.value })}
                  required
                />
              </Field>
              <Field label="New password" htmlFor="pw-next" required hint="At least 8 characters">
                <input
                  id="pw-next"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={passwords.next}
                  onChange={(event) => setPasswords({ ...passwords, next: event.target.value })}
                  minLength={8}
                  required
                />
              </Field>
              <Field label="Confirm new password" htmlFor="pw-confirm" required>
                <input
                  id="pw-confirm"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={passwords.confirm}
                  onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
                  required
                />
              </Field>
              <label className="checkbox-row" style={{ marginBottom: 14 }}>
                <input
                  type="checkbox"
                  checked={passwords.revoke}
                  onChange={(event) => setPasswords({ ...passwords, revoke: event.target.checked })}
                />
                Sign out all other sessions
              </label>
              <button type="submit" className="btn paper-dark" disabled={savingPassword}>
                {savingPassword ? <Spinner label="Updating" /> : 'Update password'}
              </button>
            </form>
          </Panel>

          <Panel title="Sessions">
            <p className="small" style={{ color: 'var(--ink-soft)', marginBottom: 12 }}>
              Signed in somewhere you do not recognise? Revoke every other session — this device stays signed in.
            </p>
            <div className="row wrap">
              <button type="button" className="btn paper-ghost" onClick={revokeOthers} disabled={revoking}>
                {revoking ? <Spinner label="Revoking" /> : 'Sign out other sessions'}
              </button>
              <Link to="/security" className="btn paper-ghost">
                <Icon name="shield" size={14} />
                Security centre
              </Link>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
