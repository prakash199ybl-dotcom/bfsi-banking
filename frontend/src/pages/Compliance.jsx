import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDateTime, inr } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorNote,
  Field,
  FullLoader,
  Modal,
  PageHeader,
  Panel,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
} from '../components/ui';
import { Icon } from '../components/icons';

const DOC_LABEL = {
  aadhaar: 'Aadhaar',
  pan: 'PAN card',
  passport: 'Passport',
  voter_id: 'Voter ID',
  driving_license: 'Driving licence',
};

const RULE_LABEL = {
  large_transaction: 'Large transaction',
  structuring: 'Possible structuring',
  high_velocity: 'High-velocity debits',
};

const KYC_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

const AML_TABS = [
  { value: 'open', label: 'Open' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

const CONFIRM_LABEL = {
  approve: 'Approve submission',
  reject: 'Reject submission',
  review: 'Mark reviewed',
  dismiss: 'Dismiss alert',
};

function modalCopy(review) {
  if (!review) return { title: '', body: '' };
  const name = review.item.user?.name || review.item.full_name;
  if (review.type === 'kyc') {
    return review.action === 'approve'
      ? {
          title: 'Approve this KYC submission?',
          body: `${name} will be marked verified and receive full transfer limits. This also sends an in-app notification.`,
        }
      : {
          title: 'Reject this KYC submission?',
          body: `${name} will be asked to resubmit. Add a short reason so they know what to fix — it is shown in their notification.`,
        };
  }
  return review.action === 'review'
    ? {
        title: 'Close this alert as reviewed?',
        body: 'Use this when the activity was investigated and looks legitimate. The alert leaves the open queue.',
      }
    : {
        title: 'Dismiss this alert?',
        body: 'Dismiss only alerts you consider noise. The alert leaves the open queue and is kept for audit history.',
      };
}

export default function Compliance() {
  const { notify } = useToast();

  const [overview, setOverview] = useState(null);
  const [kycStatus, setKycStatus] = useState('pending');
  const [amlStatus, setAmlStatus] = useState('open');
  const [kycItems, setKycItems] = useState([]);
  const [amlItems, setAmlItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [review, setReview] = useState(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const [ov, kyc, aml] = await Promise.all([
        api('/compliance/overview'),
        api(`/compliance/kyc?status=${kycStatus}`),
        api(`/compliance/aml?status=${amlStatus}`),
      ]);
      setOverview(ov);
      setKycItems(kyc.items || []);
      setAmlItems(aml.items || []);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kycStatus, amlStatus]);

  function openReview(type, item, action) {
    setReview({ type, item, action });
    setNote('');
    setReviewError('');
  }

  async function submitReview() {
    if (!review) return;
    setSubmitting(true);
    setReviewError('');
    try {
      const path =
        review.type === 'kyc'
          ? `/compliance/kyc/${review.item.id}/review`
          : `/compliance/aml/${review.item.id}/review`;
      await api(path, {
        method: 'POST',
        body: { action: review.action, note: note.trim() || null },
      });
      notify(
        review.type === 'kyc'
          ? review.action === 'approve'
            ? 'Customer marked verified.'
            : 'Submission rejected and customer notified.'
          : review.action === 'review'
            ? 'Alert closed as reviewed.'
            : 'Alert dismissed.',
        'info',
        'Compliance desk'
      );
      setReview(null);
      load(true);
    } catch (err) {
      setReviewError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !overview) return <FullLoader label="Opening the compliance desk…" />;

  const copy = modalCopy(review);
  const confirmTone = review && (review.action === 'reject' || review.action === 'dismiss') ? 'danger' : 'paper-dark';

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Compliance desk"
        title="Review queue"
        subtitle="Manual KYC decisions and anti-money-laundering alerts, in one place."
        actions={
          <button type="button" className="btn ghost" onClick={() => load()} disabled={loading}>
            <Icon name="refresh" size={15} />
            Refresh queue
          </button>
        }
      />

      <ErrorNote>{loadError}</ErrorNote>

      <div className="grid grid-4">
        <StatCard
          label="Open AML alerts"
          icon="alert"
          value={overview?.open_aml_alerts ?? 0}
          hint="Awaiting investigation"
          tone={overview?.open_aml_alerts ? 'teal' : 'paper'}
        />
        <StatCard label="KYC pending" icon="idcard" value={overview?.pending_kyc ?? 0} hint="Submissions to review" />
        <StatCard label="Total customers" icon="users" value={overview?.total_customers ?? 0} hint="Customer role accounts" />
        <StatCard label="Transactions today" icon="ledger" value={overview?.transactions_today ?? 0} hint="Across all accounts" />
      </div>

      <Panel
        title="KYC submissions"
        subtitle="Approve to verify an identity; reject with a note so the customer can resubmit"
        action={<Tabs tabs={KYC_TABS} value={kycStatus} onChange={setKycStatus} paper />}
      >
        {kycItems.length === 0 ? (
          <EmptyState
            icon="idcard"
            title="Nothing in this queue"
            body={
              kycStatus === 'pending'
                ? 'New submissions will appear here the moment a customer sends documents.'
                : 'No submissions match this filter.'
            }
          />
        ) : (
          kycItems.map((item) => (
            <div key={item.id} className="queue-card">
              <div className="queue-head">
                <div>
                  <div className="queue-title">{item.user?.name || item.full_name}</div>
                  <div className="queue-sub">
                    {item.user?.email || '—'} · {DOC_LABEL[item.document_type] || item.document_type}{' '}
                    <span className="mono">{item.document_number}</span>
                  </div>
                </div>
                <div className="row wrap" style={{ gap: 6 }}>
                  <StatusBadge kind="kyc" status={item.status} />
                </div>
              </div>
              <div className="queue-sub" style={{ marginTop: 6 }}>
                Name on document: {item.full_name} · submitted {fmtDateTime(item.created_at)}
              </div>
              {item.reviewed_at && (
                <div className="queue-note">
                  Reviewed {fmtDateTime(item.reviewed_at)}
                  {item.review_note ? ` — ${item.review_note}` : ''}
                </div>
              )}
              {item.status === 'pending' && (
                <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn sm paper-dark"
                    onClick={() => openReview('kyc', item, 'approve')}
                  >
                    <Icon name="check" size={13} />
                    Approve
                  </button>
                  <button type="button" className="btn sm danger" onClick={() => openReview('kyc', item, 'reject')}>
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </Panel>

      <Panel
        title="AML alerts"
        subtitle="Automatic rules flag large, structured or rapid debits for a human look"
        action={<Tabs tabs={AML_TABS} value={amlStatus} onChange={setAmlStatus} paper />}
      >
        {amlItems.length === 0 ? (
          <EmptyState
            icon="shield"
            title="No alerts in this queue"
            body={
              amlStatus === 'open'
                ? 'The rules are quiet. New large or structured debits will raise alerts automatically.'
                : 'No alerts match this filter.'
            }
          />
        ) : (
          amlItems.map((item) => (
            <div key={item.id} className="queue-card">
              <div className="queue-head">
                <div>
                  <div className="queue-title">{RULE_LABEL[item.rule] || item.rule}</div>
                  <div className="queue-sub">
                    {item.user?.name || 'Unknown customer'}
                    {item.user?.email ? ` · ${item.user.email}` : ''}
                    {item.transaction ? ` · ${inr(item.transaction.amount)} debit` : ''}
                  </div>
                </div>
                <div className="row wrap" style={{ gap: 6 }}>
                  <StatusBadge kind="severity" status={item.severity} />
                  <StatusBadge kind="aml" status={item.status} />
                </div>
              </div>
              <div className="queue-sub" style={{ marginTop: 6 }}>{item.description}</div>
              {item.transaction?.description && (
                <div className="queue-note">
                  Ledger entry: {item.transaction.description} · {fmtDateTime(item.created_at)}
                </div>
              )}
              {item.reviewed_at && (
                <div className="queue-note">
                  Reviewed {fmtDateTime(item.reviewed_at)}
                  {item.review_note ? ` — ${item.review_note}` : ''}
                </div>
              )}
              {item.status === 'open' && (
                <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn sm paper-dark"
                    onClick={() => openReview('aml', item, 'review')}
                  >
                    <Icon name="check" size={13} />
                    Mark reviewed
                  </button>
                  <button type="button" className="btn sm paper-ghost" onClick={() => openReview('aml', item, 'dismiss')}>
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </Panel>

      <Panel title="How the rules fire">
        <div className="wizard-strip">
          <div className="wizard-step">
            <b>
              <span className="wizard-num">1</span>Large transaction
            </b>
            Any single debit at or above ₹50,000 raises a high-severity alert.
          </div>
          <div className="wizard-step">
            <b>
              <span className="wizard-num">2</span>Structuring
            </b>
            Three or more debits between ₹45,000 and ₹50,000 in 24 hours.
          </div>
          <div className="wizard-step">
            <b>
              <span className="wizard-num">3</span>High velocity
            </b>
            Five or more debits of ₹10,000+ within 10 minutes on one account.
          </div>
        </div>
        <p className="tiny muted">
          Duplicate alerts for the same rule and customer are suppressed for 24 hours to keep the queue readable.
        </p>
      </Panel>

      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        title={copy.title}
        subtitle={
          review?.type === 'kyc'
            ? `${review.item.full_name} · ${DOC_LABEL[review.item.document_type] || review.item.document_type} ${review.item.document_number}`
            : review
              ? `Customer: ${review.item.user?.name || 'Unknown'}`
              : undefined
        }
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setReview(null)}>
              Cancel
            </button>
            <button type="button" className={`btn ${confirmTone}`} onClick={submitReview} disabled={submitting}>
              {submitting ? <Spinner label="Saving" /> : CONFIRM_LABEL[review?.action] || 'Confirm'}
            </button>
          </>
        }
      >
        <ErrorNote>{reviewError}</ErrorNote>
        <p className="small" style={{ color: 'var(--ink-soft)', marginBottom: 12 }}>{copy.body}</p>
        <Field label="Review note" hint="Optional · shown to the customer for KYC decisions" htmlFor="review-note">
          <textarea
            id="review-note"
            className="textarea"
            rows={3}
            maxLength={255}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={review?.type === 'kyc' ? 'e.g. Blurred document, please resubmit' : 'e.g. Rent payment, verified with customer'}
          />
        </Field>
        <Badge tone="muted">No money moves from this action</Badge>
      </Modal>
    </div>
  );
}
