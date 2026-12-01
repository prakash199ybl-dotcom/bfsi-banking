import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, fmtDateTime, inr, inr0, maskAccount, timeAgo } from '../lib/format';
import { Badge, EmptyState, FullLoader, PageHeader, Panel, StatCard, StatusBadge } from '../components/ui';
import { Icon } from '../components/icons';

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const { user } = useAuth();
  const { notify } = useToast();
  const { lastEvent } = useSocket();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [splits, setSplits] = useState({ owned: [], involved: [] });
  const [scheduled, setScheduled] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const [profileData, txData, analyticsData, splitsData, scheduledData] = await Promise.all([
          api('/profile'),
          api('/transactions?limit=8'),
          api('/transactions/analytics?months=6'),
          api('/splits'),
          api('/scheduled-transfers'),
        ]);
        setProfile(profileData);
        setTransactions(txData.items);
        setAnalytics(analyticsData);
        setSplits(splitsData);
        setScheduled(scheduledData.items);
      } catch (err) {
        notify(err.message, 'danger', 'Could not load dashboard');
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!lastEvent) return;
    if (['transaction:new', 'split:updated', 'notification:new'].includes(lastEvent.type)) load(true);
  }, [lastEvent, load]);

  if (loading || !profile) {
    return <FullLoader label="Balancing the books…" />;
  }

  const accounts = profile.accounts || [];
  const totalBalance = round2(accounts.reduce((sum, account) => sum + Number(account.balance), 0));
  const summary = analytics?.summary || { total_credit: 0, total_debit: 0, count: 0 };
  const categories = (analytics?.by_category || []).slice(0, 5);
  const topCategoryTotal = categories.reduce((max, row) => Math.max(max, row.total), 0) || 1;

  const toCollect = round2(
    splits.owned
      .filter((split) => split.status === 'open')
      .reduce((sum, split) => sum + (split.totals.member_total - split.totals.settled), 0)
  );
  const toPay = round2(
    splits.involved
      .filter((split) => split.status === 'open')
      .reduce((sum, split) => {
        const mine = split.shares.find((share) => share.user_id === user?.id);
        return sum + (mine && mine.status !== 'settled' ? mine.amount : 0);
      }, 0)
  );
  const upcoming = scheduled.filter((item) => item.status === 'active').slice(0, 3);
  const firstName = (profile.user?.name || 'there').split(' ')[0];

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long' })}
        title={`${greeting()}, ${firstName}.`}
        subtitle="Everything in one ledger — balances, spending, splits and the latest security signals."
        actions={
          <>
            <Link to="/transactions" className="btn ghost">
              <Icon name="receipt" size={15} />
              Activity
            </Link>
            <Link to="/transfers" className="btn brass">
              <Icon name="send" size={15} />
              Send money
            </Link>
          </>
        }
      />

      <section className="hero-balance">
        <div className="row between wrap">
          <div>
            <div className="hero-label">Total available balance</div>
            <div className="hero-amount">{inr(totalBalance)}</div>
            <div className="hero-sub">
              Across {accounts.length} account{accounts.length === 1 ? '' : 's'} · {profile.unread_notifications} unread
              notification{profile.unread_notifications === 1 ? '' : 's'}
            </div>
          </div>
          <Badge tone="dark" dot>
            Simulated funds
          </Badge>
        </div>

        <div className="hero-actions">
          <Link to="/transfers" className="btn brass">
            <Icon name="transfer" size={15} />
            Transfer
          </Link>
          <Link to="/transactions" className="btn ghost">
            <Icon name="split" size={15} />
            Split a bill
          </Link>
          <Link to="/statements" className="btn ghost">
            <Icon name="download" size={15} />
            Statement
          </Link>
        </div>

        <div className="hero-accounts">
          {accounts.map((account) => (
            <div key={account.id} className="account-chip">
              {account.account_type} · {maskAccount(account.account_number)}
              <b>{inr(account.balance)}</b>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-4">
        <StatCard
          label="Money in"
          icon="arrowDownLeft"
          value={inr0(summary.total_credit)}
          hint={`${summary.count} transactions · last 6 months`}
        />
        <StatCard
          label="Money out"
          icon="arrowUpRight"
          value={inr0(summary.total_debit)}
          hint={`Net ${inr0(summary.total_credit - summary.total_debit)}`}
        />
        <StatCard
          label="Splits to collect"
          icon="split"
          value={inr0(toCollect)}
          hint={toPay > 0 ? `You owe ${inr0(toPay)} across splits` : 'Nothing to pay right now'}
        />
        <StatCard
          label="Upcoming transfers"
          icon="calendar"
          value={upcoming.length}
          hint={upcoming.length ? `Next ${fmtDate(upcoming[0].next_run_at)}` : 'No active schedules'}
        />
      </div>

      <div className="grid grid-2-1">
        <Panel
          title="Recent activity"
          subtitle="Latest postings across your accounts"
          action={
            <Link to="/transactions" className="btn link">
              View all
            </Link>
          }
          padded={false}
        >
          {transactions.length === 0 ? (
            <div className="paper-pad">
              <EmptyState
                icon="receipt"
                title="No transactions yet"
                body="Make your first transfer or wait for a scheduled credit to land here."
                action={
                  <Link to="/transfers" className="btn paper-dark sm">
                    Send money
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="list-rows" style={{ padding: '6px 22px 10px' }}>
              {transactions.map((tx) => (
                <div className="list-row" key={tx.id}>
                  <span className={`icon-bubble ${tx.type === 'credit' ? 'green' : 'red'}`}>
                    <Icon name={tx.type === 'credit' ? 'arrowDownLeft' : 'arrowUpRight'} size={16} />
                  </span>
                  <div className="row-main">
                    <div className="row-title">{tx.description}</div>
                    <div className="row-sub">
                      {tx.category} · {maskAccount(tx.account?.account_number)} · {timeAgo(tx.created_at)}
                    </div>
                  </div>
                  <div className="right">
                    <div className={tx.type === 'credit' ? 'amount-credit' : 'amount-debit'}>
                      {tx.type === 'credit' ? '+' : '−'}
                      {inr(tx.amount)}
                    </div>
                    {tx.type === 'debit' && tx.status === 'success' ? (
                      <button
                        type="button"
                        className="btn link"
                        onClick={() => navigate(`/transactions?split=${tx.id}`)}
                      >
                        Split
                      </button>
                    ) : (
                      <StatusBadge kind="tx" status={tx.status} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <div className="stack-lg">
          <Panel
            title="Spending by category"
            subtitle="Debits over the last 6 months"
            action={
              <Link to="/analytics" className="btn link">
                Insights
              </Link>
            }
          >
            {categories.length === 0 ? (
              <div className="center-note">No spending yet.</div>
            ) : (
              <div>
                {categories.map((row) => (
                  <div className="cat-row" key={row.category}>
                    <span className="cat-name">{row.category}</span>
                    <span className="cat-track">
                      <span
                        className="cat-fill"
                        style={{ display: 'block', width: `${Math.max(4, (row.total / topCategoryTotal) * 100)}%` }}
                      />
                    </span>
                    <span className="cat-amount">{inr0(row.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Split-wise"
            action={
              <Link to="/split-wise" className="btn link">
                Open
              </Link>
            }
          >
            <div className="split-summary" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="mini-stat">
                <div className="mini-label">To collect</div>
                <div className="mini-value">{inr0(toCollect)}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-label">To pay</div>
                <div className="mini-value">{inr0(toPay)}</div>
              </div>
            </div>
            <div className="mini-label" style={{ marginTop: 12 }}>
              {splits.owned.length} created · {splits.involved.length} shared with you
            </div>
            <Link to="/split-wise" className="btn sm paper-ghost mt-8">
              <Icon name="split" size={14} />
              Manage splits
            </Link>
          </Panel>

          <Panel title="Upcoming transfers">
            {upcoming.length === 0 ? (
              <div className="center-note">No scheduled transfers.</div>
            ) : (
              <div className="list-rows">
                {upcoming.map((item) => (
                  <div key={item.id} className="list-row">
                    <span className="icon-bubble">
                      <Icon name="calendar" size={16} />
                    </span>
                    <div className="row-main">
                      <div className="row-title">{item.to_name}</div>
                      <div className="row-sub">
                        {item.frequency} · {fmtDateTime(item.next_run_at)}
                      </div>
                    </div>
                    <span className="amount-debit">{inr(item.amount)}</span>
                  </div>
                ))}
              </div>
            )}
            <Link to="/scheduled" className="btn sm paper-ghost mt-8">
              Manage schedules
            </Link>
          </Panel>

          <Panel title="Account status">
            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">KYC</span>
                <span className="kv-val">
                  <StatusBadge kind="kyc" status={profile.user?.kyc_status || 'pending'} />
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Account holder</span>
                <span className="kv-val">{profile.user?.name}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Member since</span>
                <span className="kv-val">{fmtDate(profile.user?.created_at)}</span>
              </div>
            </div>
            <Link to="/security" className="btn sm paper-ghost mt-8">
              <Icon name="shield" size={14} />
              Security centre
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
