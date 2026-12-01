import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { fmtDate, inr } from '../lib/format';
import { Badge, EmptyState, FullLoader, StatusBadge } from '../components/ui';
import { Icon } from '../components/icons';

export default function PublicSplit() {
  const { token } = useParams();

  const [split, setSplit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api(`/splits/public/${token}`, { auth: false })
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
  }, [token]);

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

          <div className="public-total">{inr(split.total_amount)}</div>
          {split.note && (
            <p className="small" style={{ color: 'var(--ink-soft)' }}>
              “{split.note}”
            </p>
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
