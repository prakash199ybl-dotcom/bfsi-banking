import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, fmtDateTime, inr } from '../lib/format';
import {
  Badge,
  CopyButton,
  EmptyState,
  FullLoader,
  Modal,
  PageHeader,
  Panel,
  ProgressBar,
  Spinner,
  StatusBadge,
} from '../components/ui';
import { Icon } from '../components/icons';

export default function SplitDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const { lastEvent } = useSocket();
  const navigate = useNavigate();

  const [split, setSplit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resending, setResending] = useState(false);

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const data = await api(`/splits/${id}`);
      setSplit(data.split);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (lastEvent?.type === 'split:updated' && lastEvent.payload?.split_id === id) load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent]);

  async function markPaid(share) {
    setActionId(share.id);
    try {
      const result = await api(`/splits/${id}/shares/${share.id}/mark-paid`, { method: 'POST' });
      setSplit(result.split);
      notify(
        share.user_id === user?.id ? 'Your share is marked paid. The payer will confirm.' : 'Share marked as paid.',
        'info',
        'Split-wise'
      );
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setActionId('');
    }
  }

  async function confirmShare(share) {
    setActionId(share.id);
    try {
      const result = await api(`/splits/${id}/shares/${share.id}/confirm`, { method: 'POST' });
      setSplit(result.split);
      notify(`${inr(share.amount)} settlement credited to your account.`, 'info', 'Settlement confirmed');
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setActionId('');
    }
  }

  async function cancelSplit() {
    setCancelling(true);
    try {
      const result = await api(`/splits/${id}`, { method: 'DELETE' });
      setSplit(result.split);
      setCancelOpen(false);
      notify('Split cancelled. No payment is needed.', 'info', 'Split-wise');
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setCancelling(false);
    }
  }

  async function resendInvites() {
    setResending(true);
    try {
      const result = await api(`/splits/${id}/invites`, { method: 'POST' });
      notify(
        result.sent ? `Invite email sent to ${result.sent} contact${result.sent === 1 ? '' : 's'}.` : 'No pending external contacts to invite.',
        'info',
        'Split-wise'
      );
      load(true);
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setResending(false);
    }
  }

  if (loading) return <FullLoader label="Opening the shared bill…" />;

  if (error || !split) {
    return (
      <div className="stack-lg">
        <PageHeader eyebrow="Sharing" title="Split-wise" />
        <Panel>
          <EmptyState
            icon="alert"
            title="Split not found"
            body={error || 'This split may have been removed or does not belong to you.'}
            action={
              <Link to="/split-wise" className="btn paper-dark sm">
                Back to splits
              </Link>
            }
          />
        </Panel>
      </div>
    );
  }

  const isOwner = split.role === 'owner';
  const mine = split.shares.find((share) => share.user_id === user?.id);
  const pendingInvites = split.shares.filter((share) => !share.user_id && share.status === 'pending');
  const outstanding = Math.max(0, split.totals.member_total - split.totals.settled);
  const canCancel = isOwner && split.status === 'open' && split.totals.settled === 0;

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Sharing · Split-wise"
        title={split.title}
        subtitle={split.note || `Created ${fmtDate(split.created_at)}`}
        actions={
          <>
            <Link to="/split-wise" className="btn ghost">
              <Icon name="chevronLeft" size={15} />
              All splits
            </Link>
            {isOwner && split.status === 'open' && pendingInvites.length > 0 && (
              <button type="button" className="btn paper-ghost" onClick={resendInvites} disabled={resending}>
                {resending ? <Spinner label="Sending" /> : <><Icon name="mail" size={15} /> Email invites</>}
              </button>
            )}
            {canCancel && (
              <button type="button" className="btn danger" onClick={() => setCancelOpen(true)}>
                <Icon name="close" size={15} />
                Cancel split
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-2-1">
        <div className="stack-lg">
          <Panel
            title="Bill overview"
            action={<StatusBadge kind="split" status={split.status} />}
          >
            <div className="split-summary">
              <div className="mini-stat">
                <div className="mini-label">Total bill</div>
                <div className="mini-value">{inr(split.total_amount)}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-label">{isOwner ? 'Your share' : 'Your share'}</div>
                <div className="mini-value">{inr(isOwner ? split.owner_share : mine ? mine.amount : 0)}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-label">Collected</div>
                <div className="mini-value">{inr(split.totals.settled)}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-label">Outstanding</div>
                <div className="mini-value">{inr(outstanding)}</div>
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <div className="progress-label">
                <span>Members settled</span>
                <span>
                  {inr(split.totals.settled)} of {inr(split.totals.member_total)}
                </span>
              </div>
              <ProgressBar value={split.totals.settled} max={split.totals.member_total} />
            </div>

            <div className="divider" />

            <div className="row between wrap" style={{ gap: 10 }}>
              <span className="caps">Shareable read-only link</span>
              <div className="row" style={{ gap: 6 }}>
                <CopyButton value={split.share_link} label="Copy link" />
                <a
                  className="btn sm paper-ghost"
                  href={split.share_link}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="external" size={13} />
                  Open
                </a>
              </div>
            </div>
            <div className="split-link-box mt-8">
              <code>{split.share_link}</code>
            </div>
            <p className="tiny muted mt-8">
              Anyone with this link sees the bill breakdown only — no emails, balances or account numbers. Each external
              member also gets a personal invite link with a secure “mark my share paid” action.
            </p>
          </Panel>

          <Panel
            title="Members"
            subtitle={`${split.shares.length} share${split.shares.length === 1 ? '' : 's'} · ${
              split.owner_share > 0 ? `your share ${inr(split.owner_share)}` : 'you are not included'
            }`}
            padded={false}
          >
            <div style={{ padding: '6px 22px 14px' }}>
              {split.owner_share > 0 && (
                <div className="member-row">
                  <div>
                    <div className="member-name">
                      {split.owner?.name} <Badge tone="brass">Payer</Badge>
                    </div>
                    <div className="member-mail">{split.owner?.email}</div>
                  </div>
                  <div className="right">
                    <div className="amount-debit">{inr(split.owner_share)}</div>
                    <span className="tiny muted">Own share</span>
                  </div>
                  <div />
                </div>
              )}

              {split.shares.map((share) => (
                <div className="member-row" key={share.id}>
                  <div>
                    <div className="member-name">
                      {share.contact_name}
                      {share.user_id === user?.id && <span className="muted small"> · You</span>}
                      {share.is_app_user ? <Badge tone="green">App user</Badge> : <Badge tone="muted">External</Badge>}
                    </div>
                    <div className="member-mail">{share.contact_email || 'No email on file'}</div>
                  </div>
                  <div className="right">
                    <div className="amount-debit">{inr(share.amount)}</div>
                    <StatusBadge kind="share" status={share.status} />
                  </div>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    {split.status === 'open' && isOwner && share.status === 'pending' && share.invite_link && (
                      <>
                        <CopyButton value={share.invite_link} label="Copy invite" />
                        <a
                          className="btn sm paper-ghost"
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Hi ${share.contact_name}, ${split.owner?.name || 'I'} split "${split.title}" with you — your share is ${inr(
                              share.amount
                            )}. Mark it paid here: ${share.invite_link}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Icon name="send" size={13} />
                          WhatsApp
                        </a>
                      </>
                    )}
                    {split.status === 'open' && isOwner && share.status === 'pending' && (
                      <button
                        type="button"
                        className="btn sm paper-ghost"
                        onClick={() => markPaid(share)}
                        disabled={actionId === share.id}
                      >
                        Mark paid
                      </button>
                    )}
                    {split.status === 'open' && isOwner && share.status === 'marked_paid' && (
                      <button
                        type="button"
                        className="btn sm paper-dark"
                        onClick={() => confirmShare(share)}
                        disabled={actionId === share.id}
                      >
                        {actionId === share.id ? <Spinner /> : <Icon name="check" size={13} />}
                        Confirm
                      </button>
                    )}
                    {split.status === 'open' && !isOwner && mine?.id === share.id && share.status === 'pending' && (
                      <button
                        type="button"
                        className="btn sm paper-dark"
                        onClick={() => markPaid(share)}
                        disabled={actionId === share.id}
                      >
                        {actionId === share.id ? <Spinner /> : 'Mark my share paid'}
                      </button>
                    )}
                    {!isOwner && mine?.id === share.id && share.status === 'marked_paid' && (
                      <span className="tiny muted nowrap">Awaiting payer</span>
                    )}
                    {share.status === 'settled' && share.settled_at && (
                      <span className="tiny muted nowrap">{fmtDate(share.settled_at)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="stack-lg">
          <Panel title="Original transaction">
            {split.transaction ? (
              <div className="stack">
                <div className="receipt">
                  <div className="doc-label">Debit</div>
                  <div className="receipt-amount">{inr(split.transaction.amount)}</div>
                  <div className="tx-desc" style={{ marginTop: 4 }}>{split.transaction.description}</div>
                  <div className="tx-meta">
                    {split.transaction.category} · {fmtDateTime(split.transaction.created_at)}
                  </div>
                </div>
                <Link to="/transactions" className="btn sm paper-ghost">
                  <Icon name="receipt" size={14} />
                  View in ledger
                </Link>
              </div>
            ) : (
              <div className="center-note">Transaction not available.</div>
            )}
          </Panel>

          <Panel title="Totals">
            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">Bill total</span>
                <span className="kv-val">{inr(split.total_amount)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Your share</span>
                <span className="kv-val">{inr(isOwner ? split.owner_share : mine ? mine.amount : 0)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Member shares</span>
                <span className="kv-val">{inr(split.totals.member_total)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Marked paid</span>
                <span className="kv-val">{inr(split.totals.marked)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Settled</span>
                <span className="kv-val">{inr(split.totals.settled)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Outstanding</span>
                <span className="kv-val">{inr(outstanding)}</span>
              </div>
            </div>
          </Panel>

          <Panel title="Settlement flow">
            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">1 · Member</span>
                <span className="kv-val">Marks share as paid</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">2 · Payer</span>
                <span className="kv-val">Confirms money received</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">3 · Ledger</span>
                <span className="kv-val">Simulated credit posted</span>
              </div>
            </div>
            <div className="notice dark mt-16">
              <Icon name="info" size={14} />
              <span>
                Only the payer can confirm a settlement. If you are a member, mark your share paid once you have
                transferred the money directly.
              </span>
            </div>
          </Panel>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this split"
        subtitle={split.title}
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setCancelOpen(false)}>
              Keep it
            </button>
            <button type="button" className="btn paper-dark" onClick={cancelSplit} disabled={cancelling}>
              {cancelling ? <Spinner label="Cancelling" /> : 'Cancel split'}
            </button>
          </>
        }
      >
        <p className="small" style={{ color: 'var(--ink-soft)' }}>
          The split will close and members will be told that no payment is needed. This cannot be undone. Cancelling is
          blocked once any share has been settled.
        </p>
      </Modal>
    </div>
  );
}
