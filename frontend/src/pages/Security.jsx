import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDateTime, riskTone, timeAgo } from '../lib/format';
import {
  Badge,
  ErrorNote,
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
  otp_sent: 'OTP requested',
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

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const result = await api('/security/overview');
      setData(result);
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
      notify('Device removed. It will need email verification on the next sign-in.', 'info', 'Device forgotten');
      setDeviceToRemove(null);
      load(true);
    } catch (err) {
      notify(err.message, 'danger', 'Security');
    } finally {
      setRemoving(false);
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

          <Panel title="Known devices" subtitle="A device becomes trusted after an email verification code" padded={false}>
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
                An unknown device adds a large risk weight and triggers an email code.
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
                Recent failed attempts stack up. Above 60, you get an alert and mandatory OTP.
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
          The next sign-in from this device will be scored as unknown and will need an email verification code. This does
          not sign the device out immediately.
        </p>
      </Modal>
    </div>
  );
}
