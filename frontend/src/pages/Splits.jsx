import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, inr, inr0 } from '../lib/format';
import {
  CopyButton,
  EmptyState,
  FullLoader,
  PageHeader,
  Panel,
  ProgressBar,
  StatCard,
  StatusBadge,
  Tabs,
} from '../components/ui';
import { Icon } from '../components/icons';

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export default function Splits() {
  const { user } = useAuth();
  const { notify } = useToast();
  const { lastEvent } = useSocket();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] = useState({ owned: [], involved: [] });
  const [tab, setTab] = useState(searchParams.get('tab') === 'involved' ? 'involved' : 'owned');
  const [loading, setLoading] = useState(true);

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    try {
      const result = await api('/splits');
      setData(result);
    } catch (err) {
      notify(err.message, 'danger', 'Split-wise');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (lastEvent?.type === 'split:updated') load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent]);

  if (loading) return <FullLoader label="Gathering shared bills…" />;

  const owned = data.owned || [];
  const involved = data.involved || [];

  const toCollect = round2(
    owned
      .filter((split) => split.status === 'open')
      .reduce((sum, split) => sum + (split.totals.member_total - split.totals.settled), 0)
  );
  const youOwe = round2(
    involved
      .filter((split) => split.status === 'open')
      .reduce((sum, split) => {
        const mine = split.shares.find((share) => share.user_id === user?.id);
        return sum + (mine && mine.status !== 'settled' ? mine.amount : 0);
      }, 0)
  );
  const settledTotal = round2(owned.reduce((sum, split) => sum + split.totals.settled, 0));
  const openCount = owned.filter((split) => split.status === 'open').length;

  const activeList = tab === 'owned' ? owned : involved;

  function switchTab(value) {
    setTab(value);
    setSearchParams(value === 'involved' ? { tab: 'involved' } : {});
  }

  function cardSplit(split) {
    const mine = split.shares.find((share) => share.user_id === user?.id);
    const outstanding = round2(split.totals.member_total - split.totals.settled);
    return (
      <div
        key={split.id}
        className="split-card"
        role="button"
        tabIndex={0}
        onClick={() => navigate(`/split-wise/${split.id}`)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') navigate(`/split-wise/${split.id}`);
        }}
      >
        <div className="split-card-title">
          <span>{split.title}</span>
          <StatusBadge kind="split" status={split.status} />
        </div>
        <div className="split-card-meta">
          {split.role === 'owner' ? `Paid by you · ${split.shares.length} members` : `From ${split.owner?.name}`} ·{' '}
          {fmtDate(split.created_at)}
        </div>

        {split.status === 'open' && (
          <div>
            <div className="progress-label">
              <span>Collected {inr(split.totals.settled)}</span>
              <span>of {inr(split.totals.member_total)}</span>
            </div>
            <ProgressBar value={split.totals.settled} max={split.totals.member_total} thin />
          </div>
        )}

        <div className="split-card-total">
          <span>{split.role === 'owner' ? (outstanding > 0 ? 'Still to collect' : 'Fully collected') : 'Your share'}</span>
          <b>{inr(split.role === 'owner' ? outstanding : mine ? mine.amount : 0)}</b>
        </div>

        <div className="row between" onClick={(event) => event.stopPropagation()}>
          <span className="tiny muted">Bill {inr(split.total_amount)}</span>
          <CopyButton value={split.share_link} label="Copy link" />
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Sharing"
        title="Split-wise"
        subtitle="Turn group spending into clear, trackable shares. Members mark paid, you confirm, the ledger records the settlement."
        actions={
          <button type="button" className="btn ghost" onClick={() => navigate('/transactions')}>
            <Icon name="receipt" size={15} />
            Pick a transaction
          </button>
        }
      />

      <div className="grid grid-4">
        <StatCard label="To collect" icon="split" value={inr0(toCollect)} hint={`${openCount} open split${openCount === 1 ? '' : 's'} you paid`} />
        <StatCard label="You owe" icon="wallet" value={inr0(youOwe)} hint={`${involved.length} shared with you`} />
        <StatCard label="Settled to you" icon="check" value={inr0(settledTotal)} hint="Confirmed settlements" />
        <StatCard
          label="Bills split"
          icon="ledger"
          value={owned.length + involved.length}
          hint="Across both roles"
        />
      </div>

      <Panel
        title="Your splits"
        subtitle="Owned bills and bills you are part of"
        action={
          <Tabs
            tabs={[
              { value: 'owned', label: 'I paid', count: owned.length },
              { value: 'involved', label: 'Shared with me', count: involved.length },
            ]}
            value={tab}
            onChange={switchTab}
            paper
          />
        }
      >
        {activeList.length === 0 ? (
          <EmptyState
            icon="split"
            title={tab === 'owned' ? 'No splits created yet' : 'No bills shared with you'}
            body={
              tab === 'owned'
                ? 'Open a debit in Transactions and choose Split to divide it among friends.'
                : 'When someone adds you to a split, it will show up here with your share.'
            }
            action={
              <button type="button" className="btn paper-dark sm" onClick={() => navigate('/transactions')}>
                Open transactions
              </button>
            }
          />
        ) : (
          <div className="grid grid-2">{activeList.map(cardSplit)}</div>
        )}
      </Panel>

      <Panel title="How settlement works">
        <div className="wizard-strip">
          <div className="wizard-step">
            <b>
              <span className="wizard-num">1</span>Mark paid
            </b>
            A member taps “Mark my share as paid” once they pay you directly.
          </div>
          <div className="wizard-step">
            <b>
              <span className="wizard-num">2</span>You confirm
            </b>
            The payer confirms the money arrived; the share is locked as settled.
          </div>
          <div className="wizard-step">
            <b>
              <span className="wizard-num">3</span>Ledger updates
            </b>
            A simulated credit is posted under “Split Settlement” and the balance rises.
          </div>
        </div>
        <p className="tiny muted">
          External contacts get a read-only link showing the same breakdown. No real payment is taken — this is a
          simulated settlement flow.
        </p>
      </Panel>
    </div>
  );
}
