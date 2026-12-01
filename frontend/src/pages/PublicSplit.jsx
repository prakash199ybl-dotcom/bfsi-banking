import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { fmtDate, inr } from '../lib/format';
import { useToast } from '../contexts/ToastContext';
import { Badge, EmptyState, FullLoader, Spinner, StatusBadge } from '../components/ui';
import { Icon } from '../components/icons';

export default function PublicSplit() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const shareToken = searchParams.get('share') || '';
  const { notify } = useToast();

  const [split, setSplit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const query = shareToken ? `?share=${encodeURIComponent(shareToken)}` : '';
    api(`/splits/public/${token}${query}`, { auth: false })
      .then((data) => {
        if (alive) setSplit(data.split);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [token, shareToken]);

  async function markPaid() {
    setPaying(true);
    try {
      const result = await api(`/splits/public/${token}/pay`, {
        method: 'POST',
        auth: false,
        body: { share_token: shareToken },
      });
      setSplit(result.split);
      notify('Your share is marked as paid. The payer will confirm.', 'info', 'Split-wise');
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setPaying(false);
    }
  }

  const viewer = split?.viewer;
  const outstanding = split ? split.totals.member_total - split.totals.settled : 0;

  return (
    <div className="public-wrap">
      <Link to="/" className="public-brand">
        <span className="brand-mark">₹</span>
        BFSI Ledger
      </Link>
      <div className="public-kicker">Shared bill · read-only link</div>

      {loading ? (
        <FullLoader label="Opening the shared bill…" />
      ) : error || !split ? (
        <div className="public-card">
          <EmptyState
            icon="alert"
            title="This split link is not available"
            body={error || 'The link may be mistyped, or the split was cancelled or removed.'}
            action={
              <Link to="/login" className="btn paper-dark sm">
                Open the app
              </Link>
            }
          />
        </div>
      ) : (
        <div className="public-card">
          <div className="row between" style={{ gap: 10 }}>
            <Badge tone="brass">Split-wise</Badge>
            <StatusBadge kind="split" status={split.status} />
          </div>

          <h1 className="public-title">{split.title}</h1>
          <div className="public-owner">
            Paid by {split.owner_name} · shared {fmtDate(split.created_at)}
          </div>

          {viewer && (
            <div className="notice dark mt-16" style={{ textAlign: 'left', alignItems: 'flex-start' }}>
              <Icon name={viewer.status === 'settled' ? 'check' : 'info'} size={14} />
              <span>
                <strong>Hi {viewer.name}.</strong> Your share is <strong>{inr(viewer.amount)}</strong>.{' '}
                {viewer.can_mark_paid ? (
                  <>Mark it below once you have transferred the money — no account needed.</>
                ) : viewer.status === 'marked_paid' ? (
                  <>You marked this as paid. {split.owner_name} will confirm when the money arrives.</>
                ) : viewer.status === 'settled' ? (
                  <>This share is settled — {split.owner_name} confirmed receipt. All done.</>
                ) : viewer.is_app_user ? (
                  <>This share is linked to an app member. Sign in to manage it.</>
                ) : (
                  <>This split is closed, so no payment is needed.</>
                )}
              </span>
            </div>
          )}

          <div className="public-total">{inr(split.total_amount)}</div>
          {split.note && (
            <p className="small" style={{ color: 'var(--ink-soft)' }}>
              “{split.note}”
            </p>
          )}

          {viewer && viewer.can_mark_paid && (
            <div style={{ display: 'grid', gap: 8, margin: '16px 0 4px' }}>
              <button type="button" className="btn paper-dark block" onClick={markPaid} disabled={paying}>
                {paying ? <Spinner label="Marking paid" /> : <>I&apos;ve paid {inr(viewer.amount)}</>}
              </button>
              <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
                Transfer the money to {split.owner_name} directly, then tap the button. {split.owner_name} confirms
                receipt in the app.
              </p>
            </div>
          )}

          {viewer && !viewer.is_app_user && viewer.status !== 'settled' && (
            <div
              className="mt-16"
              style={{
                border: '1px dashed rgba(23, 37, 31, 0.2)',
                borderRadius: 12,
                padding: '12px 14px',
                display: 'grid',
                gap: 6,
              }}
            >
              <div className="caps">Track this in the app</div>
              <p className="tiny muted" style={{ margin: 0, lineHeight: 1.5 }}>
                Create a free BFSI Ledger account with <strong>{viewer.email_masked}</strong> and this share attaches
                to your ledger automatically — you&apos;ll see it in Split-wise and get updates when it settles.
              </p>
              <div className="row" style={{ gap: 8 }}>
                <Link to="/register" className="btn sm paper-dark">
                  Create account
                </Link>
                <Link to="/login" className="btn sm paper-ghost">
                  Sign in
                </Link>
              </div>
            </div>
          )}

          <div className="divider" />

          {split.transaction && (
            <div className="public-row">
              <span>Original payment</span>
              <span style={{ textAlign: 'right' }}>
                {split.transaction.description}
                <br />
                <span className="tiny muted">{fmtDate(split.transaction.date)}</span>
              </span>
            </div>
          )}

          <div className="public-row">
            <span>
              <b>{split.owner_name}</b> <span className="tiny muted">(paid the bill)</span>
            </span>
            <span className="mono">{inr(split.owner_share)}</span>
          </div>

          {(split.shares || []).map((share, index) => (
            <div className="public-row" key={`${share.name}-${index}`}>
              <span className="row wrap" style={{ gap: 6 }}>
                {share.name || 'Member'}
                {viewer && share.you && <Badge tone="green">You</Badge>}
                <Badge tone={share.is_app_user ? 'brass' : 'muted'}>
                  {share.is_app_user ? 'App member' : 'External'}
                </Badge>
              </span>
              <span className="row" style={{ gap: 8 }}>
                <span className="mono">{inr(share.amount)}</span>
                <StatusBadge kind="share" status={share.status} />
              </span>
            </div>
          ))}

          <div className="divider" />

          <div className="public-row">
            <span>Member shares</span>
            <span className="mono">{inr(split.totals.member_total)}</span>
          </div>
          <div className="public-row">
            <span>Settled</span>
            <span className="mono">{inr(split.totals.settled)}</span>
          </div>
          <div className="public-row">
            <span>Outstanding</span>
            <span className="mono">{inr(outstanding)}</span>
          </div>

          <p className="public-note">
            <Icon name="info" size={12} /> This is a read-only summary — no payment is collected on this page.{' '}
            {split.owner_name} confirms each settlement inside the app.
          </p>
        </div>
      )}

      <div className="public-foot">
        A simulated banking demo. <Link to="/login">Open the app</Link>
      </div>
    </div>
  );
}
