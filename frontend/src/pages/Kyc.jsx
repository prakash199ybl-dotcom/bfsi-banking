import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, fmtDateTime } from '../lib/format';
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

const DOC_TYPES = [
  { value: 'aadhaar', label: 'Aadhaar', hint: '12 digits' },
  { value: 'pan', label: 'PAN card', hint: '10 characters' },
  { value: 'passport', label: 'Passport', hint: 'Alphanumeric' },
  { value: 'voter_id', label: 'Voter ID', hint: 'Alphanumeric' },
  { value: 'driving_license', label: 'Driving licence', hint: 'Alphanumeric' },
];

const DOC_LABEL = Object.fromEntries(DOC_TYPES.map((doc) => [doc.value, doc.label]));

export default function Kyc() {
  const { user, setUser } = useAuth();
  const { notify } = useToast();

  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState({ full_name: '', document_type: 'aadhaar', document_number: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const result = await api('/kyc/status');
      setStatus(result);
      setLoadError('');
      setForm((current) => ({ ...current, full_name: current.full_name || user?.name || '' }));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !status) return <FullLoader label="Checking your verification state…" />;

  const kycStatus = status?.kyc_status || 'pending';
  const submission = status?.submission || null;
  const awaitingReview = kycStatus === 'pending' && submission && submission.status === 'pending';
  const canSubmit = kycStatus === 'rejected' || (kycStatus === 'pending' && !submission);

  const hero = {
    verified: {
      tone: 'green',
      icon: 'shield',
      heading: 'Identity verified',
      copy: 'Your documents are approved. Full transfer limits are unlocked and your profile carries a verified badge.',
    },
    rejected: {
      tone: 'red',
      icon: 'alert',
      heading: 'Submission rejected',
      copy: 'The compliance desk could not approve your last submission. Check the note below and submit again with clear details.',
    },
    pending: awaitingReview
      ? {
          tone: '',
          icon: 'clock',
          heading: 'Under review',
          copy: 'Your documents are with the compliance desk. You will receive a notification as soon as a decision is made.',
        }
      : {
          tone: '',
          icon: 'idcard',
          heading: 'Verify your identity',
          copy: 'Submit one identity document to lift transfer limits. Verification is manual in this demo and usually takes a moment.',
        },
  }[kycStatus === 'verified' ? 'verified' : kycStatus === 'rejected' ? 'rejected' : 'pending'];

  async function submit(event) {
    event.preventDefault();
    const clean = form.document_number.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Za-z0-9]{6,20}$/.test(clean)) {
      setError('Use 6–20 letters and digits, with no spaces or symbols.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('/kyc/submit', {
        method: 'POST',
        body: {
          full_name: form.full_name.trim(),
          document_type: form.document_type,
          document_number: clean,
        },
      });
      setStatus({ kyc_status: 'pending', submission: result.submission });
      if (user) setUser({ ...user, kyc_status: 'pending' });
      setForm((current) => ({ ...current, document_number: '' }));
      notify('Submission received. The compliance desk will review it shortly.', 'info', 'KYC submitted');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Verification"
        title="Identity (KYC)"
        subtitle="One document unlocks higher limits. In this demo the compliance desk reviews submissions manually."
        actions={
          <button type="button" className="btn ghost" onClick={() => load()} disabled={loading}>
            <Icon name="refresh" size={15} />
            Refresh status
          </button>
        }
      />

      {loadError && <ErrorNote>{loadError}</ErrorNote>}

      <div className="grid grid-2-1">
        <div className="stack-lg">
          <Panel padded={false}>
            <div className="kyc-status-hero">
              <span className={`kyc-ico ${hero.tone}`}>
                <Icon name={hero.icon} size={24} />
              </span>
              <div className="grow">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <div className="page-title" style={{ fontSize: 22 }}>{hero.heading}</div>
                  <StatusBadge kind="kyc" status={kycStatus} />
                </div>
                <p className="small" style={{ color: 'var(--ink-soft)', marginTop: 6 }}>
                  {hero.copy}
                </p>
              </div>
            </div>

            {submission && (
              <div style={{ padding: '0 20px 20px' }}>
                <div className="doc-preview">
                  <div className="row between wrap" style={{ gap: 8 }}>
                    <div>
                      <div className="doc-label">Submitted document</div>
                      <div className="doc-name">{DOC_LABEL[submission.document_type] || submission.document_type}</div>
                      <div className="small mono" style={{ marginTop: 2 }}>{submission.document_number}</div>
                    </div>
                    <StatusBadge kind="kyc" status={submission.status} />
                  </div>
                  <div className="kv" style={{ marginTop: 12 }}>
                    <div className="kv-row">
                      <span className="kv-key">Name on document</span>
                      <span className="kv-val">{submission.full_name}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Submitted</span>
                      <span className="kv-val">{fmtDateTime(submission.created_at)}</span>
                    </div>
                    {submission.reviewed_at && (
                      <div className="kv-row">
                        <span className="kv-key">Reviewed</span>
                        <span className="kv-val">{fmtDateTime(submission.reviewed_at)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {submission.status === 'rejected' && submission.review_note && (
                  <div className="notice danger" style={{ marginTop: 12 }}>
                    <Icon name="alert" size={15} />
                    <span>{submission.review_note}</span>
                  </div>
                )}
              </div>
            )}
          </Panel>

          {canSubmit ? (
            <Panel
              title={kycStatus === 'rejected' ? 'Submit again' : 'Submit a document'}
              subtitle="Only the last four characters are ever stored"
            >
              <form onSubmit={submit}>
                <ErrorNote>{error}</ErrorNote>
                <div className="form-grid">
                  <Field label="Full name (as on document)" htmlFor="kyc-name" required className="full">
                    <input
                      id="kyc-name"
                      className="input"
                      value={form.full_name}
                      onChange={(event) => setForm({ ...form, full_name: event.target.value })}
                      minLength={2}
                      maxLength={120}
                      required
                    />
                  </Field>
                  <Field label="Document type" htmlFor="kyc-type" required>
                    <select
                      id="kyc-type"
                      className="input"
                      value={form.document_type}
                      onChange={(event) => setForm({ ...form, document_type: event.target.value })}
                    >
                      {DOC_TYPES.map((doc) => (
                        <option key={doc.value} value={doc.value}>
                          {doc.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Document number" htmlFor="kyc-number" required hint="6–20 letters and digits">
                    <input
                      id="kyc-number"
                      className="input mono"
                      value={form.document_number}
                      onChange={(event) => setForm({ ...form, document_number: event.target.value })}
                      placeholder="e.g. 4321 8765 9012"
                      maxLength={24}
                      required
                    />
                  </Field>
                </div>
                <div className="row between wrap" style={{ gap: 10, marginTop: 6 }}>
                  <span className="tiny muted">Simulated verification — never upload real documents.</span>
                  <button type="submit" className="btn paper-dark" disabled={busy}>
                    {busy ? <Spinner label="Submitting" /> : 'Submit for review'}
                  </button>
                </div>
              </form>
            </Panel>
          ) : kycStatus === 'verified' ? (
            <Panel title="Verified account" subtitle="Nothing more to do">
              <div className="auth-success" style={{ padding: 0, textAlign: 'left' }}>
                <div className="big-check" style={{ margin: '0 0 10px' }}>
                  <Icon name="check" size={24} />
                </div>
                <p className="small" style={{ color: 'var(--ink-soft)' }}>
                  Your identity is on file and transfer limits are lifted. Keep your profile details current so risk
                  checks stay accurate.
                </p>
              </div>
              <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
                <Link to="/transfers" className="btn paper-dark sm">
                  Make a transfer
                </Link>
                <Link to="/profile" className="btn paper-ghost sm">
                  View profile
                </Link>
              </div>
            </Panel>
          ) : (
            <Panel title="What happens next">
              <div className="wizard-strip">
                <div className="wizard-step">
                  <b>
                    <span className="wizard-num">1</span>Submitted
                  </b>
                  Your document details are hashed and queued for the compliance desk.
                </div>
                <div className="wizard-step">
                  <b>
                    <span className="wizard-num">2</span>Manual review
                  </b>
                  A compliance officer approves or rejects with an optional note.
                </div>
                <div className="wizard-step">
                  <b>
                    <span className="wizard-num">3</span>Decision
                  </b>
                  You receive an in-app notification and your limits update instantly.
                </div>
              </div>
              <p className="tiny muted">
                Submitted {submission ? fmtDate(submission.created_at) : '—'}. Refresh the status if the desk has just
                processed it.
              </p>
            </Panel>
          )}
        </div>

        <div className="stack-lg">
          <Panel title="Why verify">
            <ul className="stack" style={{ gap: 10, listStyle: 'none', padding: 0, margin: 0 }}>
              <li className="row" style={{ gap: 10 }}>
                <span className="icon-bubble green">
                  <Icon name="arrowUpRight" size={15} />
                </span>
                <div>
                  <div className="tx-desc">Higher transfer limits</div>
                  <div className="tx-meta">Unverified accounts are capped at ₹10,000 per transfer.</div>
                </div>
              </li>
              <li className="row" style={{ gap: 10 }}>
                <span className="icon-bubble green">
                  <Icon name="shield" size={15} />
                </span>
                <div>
                  <div className="tx-desc">Trusted badge</div>
                  <div className="tx-meta">Your profile shows verified status to the bank’s systems.</div>
                </div>
              </li>
              <li className="row" style={{ gap: 10 }}>
                <span className="icon-bubble green">
                  <Icon name="split" size={15} />
                </span>
                <div>
                  <div className="tx-desc">Smoother settlements</div>
                  <div className="tx-meta">Fewer challenges on large transfers and split settlements.</div>
                </div>
              </li>
            </ul>
          </Panel>

          <Panel title="Accepted documents">
            <div className="kv">
              {DOC_TYPES.map((doc) => (
                <div key={doc.value} className="kv-row">
                  <span className="kv-key">{doc.label}</span>
                  <span className="kv-val">{doc.hint}</span>
                </div>
              ))}
            </div>
            <div className="notice" style={{ marginTop: 12 }}>
              <Icon name="info" size={15} />
              <span>Details are simulated. Nothing is uploaded, and only the last four characters are retained.</span>
            </div>
          </Panel>

          <Panel title="Your limits">
            <div className="row between">
              <span className="small muted">Transfers per transaction</span>
              <Badge tone={kycStatus === 'verified' ? 'green' : 'amber'}>
                {kycStatus === 'verified' ? 'No KYC cap' : '₹10,000 cap'}
              </Badge>
            </div>
            <div className="divider" />
            <p className="tiny muted">
              Fraud checks still apply after verification. Need help? <Link to="/transfers">Review transfer limits</Link>.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
