import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDateTime, riskTone, timeAgo } from '../lib/format';
import {
  Badge,
  CopyButton,
  ErrorNote,
  Field,
  FullLoader,
  Modal,
  PageHeader,
  Panel,
  Spinner,
  StatCard,
} from '../components/ui';
import { Icon } from '../components/icons';

const ATTEMPT_TONE = {
  success: 'green',
  otp_sent: 'amber',
  blocked: 'red',
  failed: 'red',
};

const ATTEMPT_LABEL = {
  success: 'Signed in',
  otp_sent: 'Verification requested',
  blocked: 'Blocked',
  failed: 'Failed attempt',
};

function riskLabel(score) {
  if (score >= 61) return 'High risk';
  if (score >= 31) return 'Medium risk';
  return 'Low risk';
}

export default function Security() {
  const { notify } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorNote, setErrorNote] = useState('');

  const [revoking, setRevoking] = useState(false);
  const [deviceToRemove, setDeviceToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  const [mfa, setMfa] = useState(null);
  const [mfaError, setMfaError] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [setupData, setSetupData] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disableError, setDisableError] = useState('');

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const [result, mfaResult] = await Promise.all([
        api('/security/overview'),
        api('/auth/mfa/status').catch(() => null),
      ]);
      setData(result);
      if (mfaResult) setMfa(mfaResult);
      setErrorNote('');
    } catch (err) {
      setErrorNote(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function revokeOthers() {
    setRevoking(true);
    try {
      const result = await api('/security/logout-others', { method: 'POST' });
      notify(
        result.other_sessions_revoked > 0
          ? `${result.other_sessions_revoked} other session(s) signed out.`
          : 'No other sessions were active.',
        'info',
        'Sessions revoked'
      );
      load(true);
    } catch (err) {
      notify(err.message, 'danger', 'Security');
    } finally {
      setRevoking(false);
    }
  }

  async function removeDevice() {
    if (!deviceToRemove) return;
    setRemoving(true);
    try {
      await api(`/auth/devices/${deviceToRemove.id}`, { method: 'DELETE' });
      notify('Device removed. It will need a verification code on the next sign-in.', 'info', 'Device forgotten');
      setDeviceToRemove(null);
      load(true);
    } catch (err) {
      notify(err.message, 'danger', 'Security');
    } finally {
      setRemoving(false);
    }
  }

  async function startMfaSetup() {
    setMfaBusy(true);
    setMfaError('');
    setRecoveryCodes([]);
    try {
      const result = await api('/auth/mfa/setup', { method: 'POST' });
      setSetupData(result);
      setMfaCode('');
    } catch (err) {
      setMfaError(err.message);
    } finally {
      setMfaBusy(false);
    }
  }

  async function confirmMfaSetup(event) {
    event.preventDefault();
    setMfaBusy(true);
    setMfaError('');
    try {
      const result = await api('/auth/mfa/enable', { method: 'POST', body: { code: mfaCode.trim() } });
      const codes = result.recovery_codes || [];
      setRecoveryCodes(codes);
      setSetupData(null);
      setMfaCode('');
      setMfa({ enabled: true, recovery_codes_remaining: codes.length });
      notify('Two-factor authentication is on. Save your recovery codes somewhere safe.', 'info', 'Authenticator enabled');
    } catch (err) {
      setMfaError(err.message);
    } finally {
      setMfaBusy(false);
    }
  }

  function cancelMfaSetup() {
    setSetupData(null);
    setMfaCode('');
    setMfaError('');
  }

  async function disableMfa(event) {
    if (event) event.preventDefault();
    setMfaBusy(true);
    setDisableError('');
    try {
      await api('/auth/mfa/disable', { method: 'POST', body: { code: disableCode.trim() } });
      setDisableOpen(false);
      setDisableCode('');
      setMfa({ enabled: false, recovery_codes_remaining: 0 });
      setSetupData(null);
      setRecoveryCodes([]);
      notify('Two-factor authentication is off. High-risk sign-ins will use email codes again.', 'info', 'Authenticator disabled');
    } catch (err) {
      setDisableError(err.message);
    } finally {
      setMfaBusy(false);
    }
  }

  if (loading && !data) return <FullLoader label="Reviewing your security trail…" />;
  if (!data) {
    return (
      <Panel title="Security centre">
        <ErrorNote>{errorNote || 'Could not load security details.'}</ErrorNote>
        <button type="button" className="btn paper-dark" onClick={() => load()}>
          Try again
        </button>
      </Panel>
    );
  }

  const devices = data.devices || [];
  const attempts = data.recent_activity || [];
  const trusted = devices.filter((device) => device.trusted);
  const highRisk = attempts.filter((attempt) => attempt.risk_score >= 61);
  const currentDevice = devices.find((device) => device.current);

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Protection"
        title="Security centre"
        subtitle="Every sign-in is scored for risk. Review sessions, known devices and the trail the bank keeps."
        actions={
          <Link to="/profile" className="btn ghost">
            <Icon name="lock" size={15} />
            Password & profile
          </Link>
        }
      />

      <div className="grid grid-4">
        <StatCard label="Active sessions" icon="shield" value={data.active_sessions} hint="Server-side sessions for this account" />
        <StatCard label="Known devices" icon="lock" value={devices.length} hint={`${trusted.length} marked trusted`} />
        <StatCard label="Current device" icon="check" value={currentDevice ? 'Recognised' : 'New'} hint={currentDevice ? 'Fingerprint matches' : 'Verify on next sign-in'} />
        <StatCard label="High-risk attempts" icon="alert" value={highRisk.length} hint="Among the last 10 sign-ins" tone={highRisk.length ? 'teal' : 'paper'} />
      </div>

      <div className="grid grid-2-1">
        <div className="stack-lg">
          <Panel
            title="Active sessions"
            subtitle="Signed-in browsers and apps holding a valid session"
            action={
              <button type="button" className="btn paper-ghost sm" onClick={revokeOthers} disabled={revoking}>
                {revoking ? <Spinner label="Revoking" /> : 'Sign out others'}
              </button>
            }
          >
            <div className="row between wrap" style={{ gap: 12 }}>
              <div className="row" style={{ gap: 11 }}>
                <span className="icon-bubble dark">
                  <Icon name="shield" size={17} />
                </span>
                <div>
                  <div className="tx-desc">{data.active_sessions} live session{data.active_sessions === 1 ? '' : 's'}</div>
                  <div className="tx-meta">
                    {currentDevice ? 'This browser is one of them' : 'This browser is not yet a trusted device'}
                  </div>
                </div>
              </div>
              <Badge tone={data.active_sessions > 1 ? 'amber' : 'green'} dot>
                {data.active_sessions > 1 ? 'Multiple sessions' : 'Only this one'}
              </Badge>
            </div>
            <div className="divider" />
            <p className="small" style={{ color: 'var(--ink-soft)' }}>
              Revoking other sessions signs out every browser except this one. Use it after changing your password or if
              something looks off.
            </p>
          </Panel>

          <Panel
            title="Two-factor authentication"
            subtitle="Authenticator app (TOTP) code on high-risk sign-ins, instead of email OTP"
            action={
              <Badge tone={mfa?.enabled ? 'green' : 'muted'} dot>
                {mfa?.enabled ? 'On' : 'Off'}
              </Badge>
            }
          >
            {recoveryCodes.length > 0 ? (
              <div className="stack">
                <div className="notice">
                  <span>
                    Save these recovery codes now. Each code works once and can be used instead of your authenticator
                    if you lose your phone. They will not be shown again.
                  </span>
                </div>
                <div className="recovery-grid">
                  {recoveryCodes.map((recoveryCode) => (
                    <code key={recoveryCode} className="secret-code">
                      {recoveryCode}
                    </code>
                  ))}
                </div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <CopyButton value={recoveryCodes.join('\n')} label="Copy all codes" />
                  <button type="button" className="btn sm paper-ghost" onClick={() => setRecoveryCodes([])}>
                    I have saved them
                  </button>
                </div>
              </div>
            ) : setupData ? (
              <form onSubmit={confirmMfaSetup}>
                <ErrorNote>{mfaError}</ErrorNote>
                <div className="mfa-setup">
                  <img
                    src={setupData.qr_data_url}
                    alt="Authenticator QR code"
                    width={176}
                    height={176}
                    className="qr-img"
                  />
                  <div className="grow">
                    <p className="small" style={{ color: 'var(--ink-soft)', marginTop: 0 }}>
                      Scan this QR code with Google Authenticator, Authy, Microsoft Authenticator or any TOTP app. You
                      can also enter this key manually:
                    </p>
                    <div className="row wrap" style={{ gap: 8, margin: '8px 0 12px' }}>
                      <code className="secret-code">{setupData.secret}</code>
                      <CopyButton value={setupData.secret} label="Copy key" />
                    </div>
                    <Field label="6-digit code from the app" htmlFor="mfa-setup-code" required>
                      <input
                        id="mfa-setup-code"
                        className="input"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={mfaCode}
                        onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                      />
                    </Field>
                  </div>
                </div>
                <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
                  <button type="submit" className="btn paper-dark sm" disabled={mfaBusy || mfaCode.length !== 6}>
                    {mfaBusy ? <Spinner label="Verifying" /> : 'Turn on two-factor'}
                  </button>
                  <button type="button" className="btn sm paper-ghost" onClick={cancelMfaSetup} disabled={mfaBusy}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : mfa?.enabled ? (
              <div className="stack">
                <div className="row between wrap" style={{ gap: 12 }}>
                  <div className="row" style={{ gap: 11 }}>
                    <span className="icon-bubble dark">
                      <Icon name="lock" size={17} />
                    </span>
                    <div>
                      <div className="tx-desc">Authenticator app protects your sign-ins</div>
                      <div className="tx-meta">
                        {mfa.recovery_codes_remaining} recovery code
                        {mfa.recovery_codes_remaining === 1 ? '' : 's'} remaining
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn sm paper-ghost"
                    onClick={() => {
                      setDisableOpen(true);
                      setDisableCode('');
                      setDisableError('');
                    }}
                  >
                    Turn off
                  </button>
                </div>
                <p className="small" style={{ color: 'var(--ink-soft)', margin: 0 }}>
                  On high-risk sign-ins you will enter the rotating 6-digit code from your app, or a recovery code,
                  instead of an email code.
                </p>
              </div>
            ) : (
              <div className="stack">
                <ErrorNote>{mfaError}</ErrorNote>
                <p className="small" style={{ color: 'var(--ink-soft)', margin: 0 }}>
                  Add a free authenticator app (Google Authenticator, Authy, Microsoft Authenticator) as a second
                  factor. On high-risk sign-ins its rotating 6-digit code replaces the email OTP. No SMS, paid service
                  or extra account needed.
                </p>
                <div>
                  <button type="button" className="btn paper-dark sm" onClick={startMfaSetup} disabled={mfaBusy}>
                    {mfaBusy ? <Spinner label="Generating" /> : 'Set up authenticator'}
                  </button>
                </div>
              </div>
            )}
          </Panel>

          <Panel
            title="Known devices"
            subtitle="A device becomes trusted after a verification code (email or authenticator)"
            padded={false}
          >
            <div style={{ padding: '8px 22px 14px' }}>
              {devices.length === 0 ? (
                <p className="small muted">No devices recorded yet.</p>
              ) : (
                devices.map((device) => (
                  <div key={device.id} className="device-row">
                    <span className="icon-bubble dark">
                      <Icon name="lock" size={16} />
                    </span>
                    <div className="grow">
                      <div className="tx-desc">
                        {device.current ? 'This device' : `Device ${device.fingerprint_preview}`}
                      </div>
                      <div className="tx-meta">
                        Last used {device.last_used_at ? fmtDateTime(device.last_used_at) : '—'}
                      </div>
                    </div>
                    <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      {device.current && <Badge tone="brass">Current</Badge>}
                      <Badge tone={device.trusted ? 'green' : 'muted'} dot>
                        {device.trusted ? 'Trusted' : 'Unverified'}
                      </Badge>
                      {!device.current && (
                        <button
                          type="button"
                          className="btn sm paper-ghost"
                          onClick={() => setDeviceToRemove(device)}
                          aria-label="Forget device"
                        >
                          <Icon name="trash" size={13} />
                          Forget
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Panel>

          <Panel title="How adaptive sign-in works">
            <div className="wizard-strip">
              <div className="wizard-step">
                <b>
                  <span className="wizard-num">1</span>Device
                </b>
                An unknown device adds a large risk weight and triggers a verification code.
              </div>
              <div className="wizard-step">
                <b>
                  <span className="wizard-num">2</span>Network & time
                </b>
                A new IP or an unusual 12am–5am sign-in raises the score further.
              </div>
              <div className="wizard-step">
                <b>
                  <span className="wizard-num">3</span>History
                </b>
                Recent failed attempts stack up. Above 60, you get an alert and mandatory verification — authenticator
                code if enabled, otherwise email OTP.
              </div>
            </div>
          </Panel>
        </div>

        <Panel title="Recent sign-in activity" subtitle="Last 10 attempts" padded={false}>
          <div style={{ padding: '6px 22px 14px' }}>
            {attempts.length === 0 ? (
              <p className="small muted">No sign-in activity recorded.</p>
            ) : (
              <div className="list-rows">
                {attempts.map((attempt) => (
                  <div key={attempt.id} className="list-row">
                    <span className={`icon-bubble ${ATTEMPT_TONE[attempt.status] === 'green' ? 'green' : 'red'}`}>
                      <Icon name={attempt.status === 'success' ? 'check' : attempt.status === 'otp_sent' ? 'mail' : 'alert'} size={15} />
                    </span>
                    <div className="row-main">
                      <div className="row-title">{ATTEMPT_LABEL[attempt.status] || attempt.status}</div>
                      <div className="row-sub">
                        {attempt.ip_address || 'Unknown IP'}
                        {attempt.device ? ` · ${attempt.device}` : ''}
                      </div>
                    </div>
                    <div className="right">
                      <Badge tone={riskTone(attempt.risk_score)}>
                        {riskLabel(attempt.risk_score)} · {attempt.risk_score}
                      </Badge>
                      <div className="tiny muted">{timeAgo(attempt.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>

      <Modal
        open={Boolean(deviceToRemove)}
        onClose={() => setDeviceToRemove(null)}
        title="Forget this device?"
        subtitle={deviceToRemove ? `Fingerprint ${deviceToRemove.fingerprint_preview}` : undefined}
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setDeviceToRemove(null)}>
              Keep device
            </button>
            <button type="button" className="btn danger" onClick={removeDevice} disabled={removing}>
              {removing ? <Spinner label="Removing" /> : 'Forget device'}
            </button>
          </>
        }
      >
        <p className="small" style={{ color: 'var(--ink-soft)' }}>
          The next sign-in from this device will be scored as unknown and will need a verification code. This does not
          sign the device out immediately.
        </p>
      </Modal>

      <Modal
        open={disableOpen}
        onClose={() => setDisableOpen(false)}
        title="Turn off two-factor?"
        subtitle="Confirm with a current authenticator code or an unused recovery code"
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setDisableOpen(false)}>
              Keep it on
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={disableMfa}
              disabled={mfaBusy || disableCode.trim().length < 6}
            >
              {mfaBusy ? <Spinner label="Turning off" /> : 'Turn off'}
            </button>
          </>
        }
      >
        <form onSubmit={disableMfa}>
          <ErrorNote>{disableError}</ErrorNote>
          <Field label="Authenticator or recovery code" htmlFor="mfa-disable-code" required>
            <input
              id="mfa-disable-code"
              className="input"
              autoComplete="one-time-code"
              maxLength={11}
              value={disableCode}
              onChange={(event) => setDisableCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 11))}
              placeholder="000000"
            />
          </Field>
        </form>
        <p className="small" style={{ color: 'var(--ink-soft)' }}>
          High-risk sign-ins will go back to email OTP codes. Your recovery codes will be deleted.
        </p>
      </Modal>
    </div>
  );
}
