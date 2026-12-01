import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { inr, inr0, monthLabel } from '../lib/format';
import { EmptyState, FullLoader, PageHeader, Panel, Spinner, StatCard } from '../components/ui';
import { Icon } from '../components/icons';

const COLORS = ['#c9a24b', '#7fae9a', '#cf6f5c', '#d9a441', '#8d7332', '#5b8f7d', '#a8927a', '#6d7f77'];
const RANGES = [3, 6, 12];

const tick = (value) => (Number(value) >= 1000 ? `${Math.round(Number(value) / 1000)}k` : Number(value));

export default function Analytics() {
  const { notify } = useToast();

  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api(`/transactions/analytics?months=${months}`)
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (!alive) return;
        notify(err.message, 'danger', 'Analytics');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [months, notify]);

  const summary = data?.summary || { total_credit: 0, total_debit: 0, count: 0 };
  const monthly = data?.monthly || [];
  const categories = data?.by_category || [];
  const topCategory = categories[0];
  const net = summary.total_credit - summary.total_debit;
  const savingsRate = summary.total_credit > 0 ? Math.round((net / summary.total_credit) * 100) : 0;
  const pieData = categories.slice(0, 6);
  const pieTotal = pieData.reduce((sum, row) => sum + row.total, 0) || 1;

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Overview"
        title="Analytics"
        subtitle="Where the money goes, month by month. Categories are assigned automatically from transaction descriptions."
        actions={
          <div className="segmented" style={{ width: 230, background: 'rgba(255,255,255,0.04)' }}>
            {RANGES.map((range) => (
              <button
                key={range}
                type="button"
                className={months === range ? 'active' : ''}
                style={months === range ? undefined : { color: 'var(--muted)' }}
                onClick={() => setMonths(range)}
              >
                {range} months
              </button>
            ))}
          </div>
        }
      />

      {loading ? (
        <div className="paper">
          <div className="center-note">
            <Spinner label="Crunching the ledger" />
          </div>
        </div>
      ) : summary.count === 0 ? (
        <Panel>
          <EmptyState
            icon="chart"
            title="No activity in this range"
            body="Make a few transfers and expenses, then come back for the breakdown."
          />
        </Panel>
      ) : (
        <>
          <div className="grid grid-4">
            <StatCard label="Total credited" icon="arrowDownLeft" value={inr0(summary.total_credit)} hint={`${summary.count} postings`} />
            <StatCard label="Total debited" icon="arrowUpRight" value={inr0(summary.total_debit)} hint="All categories" />
            <StatCard
              label="Net movement"
              icon="wallet"
              tone={net >= 0 ? 'teal' : 'paper'}
              value={inr0(net)}
              hint={net >= 0 ? 'You spent less than you earned' : 'Spending exceeded income'}
            />
            <StatCard label="Savings rate" icon="sparkle" value={`${savingsRate}%`} hint={`Over the last ${months} months`} />
          </div>

          <div className="grid grid-2-1">
            <Panel
              title="Cashflow"
              subtitle="Credits vs debits per month"
              action={
                <div className="legend">
                  <span className="legend-item">
                    <span className="legend-dot" style={{ background: '#7fae9a' }} />
                    Credit
                  </span>
                  <span className="legend-item">
                    <span className="legend-dot" style={{ background: '#c9a24b' }} />
                    Debit
                  </span>
                </div>
              }
            >
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(23,37,31,0.08)" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={tick} tickLine={false} axisLine={false} width={46} />
                    <Tooltip formatter={(value) => inr(value)} cursor={{ fill: 'rgba(201,162,75,0.08)' }} />
                    <Bar dataKey="credit" name="Credit" fill="#7fae9a" radius={[4, 4, 0, 0]} barSize={16} />
                    <Bar dataKey="debit" name="Debit" fill="#c9a24b" radius={[4, 4, 0, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Where money goes" subtitle="Share of debits by category">
              {pieData.length === 0 ? (
                <div className="center-note">No debits yet.</div>
              ) : (
                <>
                  <div className="chart-box small">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="total"
                          nameKey="category"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={2}
                          stroke="rgba(250,244,229,0.8)"
                        >
                          {pieData.map((row, index) => (
                            <Cell key={row.category} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => inr(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="legend" style={{ justifyContent: 'center' }}>
                    {pieData.map((row, index) => (
                      <span key={row.category} className="legend-item">
                        <span className="legend-dot" style={{ background: COLORS[index % COLORS.length] }} />
                        {row.category} · {Math.round((row.total / pieTotal) * 100)}%
                      </span>
                    ))}
                  </div>
                </>
              )}
            </Panel>
          </div>

          <Panel
            title="Category breakdown"
            subtitle="All debit categories in the selected range"
            action={topCategory && <span className="caps">Top: {topCategory.category}</span>}
          >
            {categories.length === 0 ? (
              <div className="center-note">No debits in this range.</div>
            ) : (
              categories.map((row) => (
                <div className="cat-row" key={row.category}>
                  <span className="cat-name">{row.category}</span>
                  <span className="cat-track">
                    <span
                      className="cat-fill"
                      style={{ display: 'block', width: `${Math.max(4, (row.total / (topCategory?.total || 1)) * 100)}%` }}
                    />
                  </span>
                  <span className="cat-amount">{inr(row.total)}</span>
                </div>
              ))
            )}
            <div className="notice" style={{ marginTop: 14 }}>
              <Icon name="info" size={14} />
              <span>
                Categories come from the auto-categorizer. “Split Settlement” credits appear when a member&apos;s share
                is confirmed by the payer.
              </span>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
