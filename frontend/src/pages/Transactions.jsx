import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDateTime, fmtShortDate, inr, maskAccount, shortId } from '../lib/format';
import { Badge, Drawer, EmptyState, Field, PageHeader, Panel, Spinner, StatusBadge } from '../components/ui';
import { Icon } from '../components/icons';
import SplitModal from '../components/SplitModal';

const LIMIT = 20;
const EMPTY_FILTERS = { q: '', type: '', category: '', from: '', to: '' };

export default function Transactions() {
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, has_more: false });
  const [form, setForm] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState({});
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState(null);
  const [splitTx, setSplitTx] = useState(null);
  const handledParam = useRef('');

  useEffect(() => {
    api('/transactions/categories')
      .then((data) => setCategories(data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    params.set('limit', String(LIMIT));
    params.set('offset', String(offset));

    api(`/transactions?${params.toString()}`)
      .then((data) => {
        if (!alive) return;
        setItems(data.items);
        setPagination(data.pagination);
      })
      .catch((err) => {
        if (!alive) return;
        notify(err.message, 'danger', 'Transactions');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [filters, offset, notify]);

  async function openSplit(transaction) {
    try {
      const { split } = await api(`/splits/transaction/${transaction.id}`);
      if (split) {
        notify('This transaction is already split.', 'info', 'Split-wise');
        navigate(`/split-wise/${split.id}`);
        return;
      }
      setDetail(null);
      setSplitTx(transaction);
    } catch (err) {
      notify(err.message, 'danger');
    }
  }

  useEffect(() => {
    const txId = new URLSearchParams(location.search).get('split');
    if (!txId || handledParam.current === txId) return;
    handledParam.current = txId;
    api(`/transactions/${txId}`)
      .then(({ transaction }) => openSplit(transaction))
      .catch((err) => notify(err.message, 'danger'));
  }, [location.search]);

  function applyFilters(event) {
    event.preventDefault();
    setOffset(0);
    setFilters({ ...form });
  }

  function clearFilters() {
    setForm(EMPTY_FILTERS);
    setFilters({});
    setOffset(0);
  }

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Money"
        title="Transactions"
        subtitle="Search the ledger, filter by category or date, and turn any debit into a split-wise bill."
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setFilters({ ...filters });
              setOffset(0);
            }}
          >
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        }
      />

      <form className="filter-bar" onSubmit={applyFilters}>
        <div className="search-wrap" style={{ flex: 2 }}>
          <Icon name="search" size={16} />
          <input
            className="input"
            value={form.q}
            onChange={(event) => setForm({ ...form, q: event.target.value })}
            placeholder="Search description or category…"
          />
        </div>
        <Field label="Type">
          <select className="select" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
            <option value="">All</option>
            <option value="credit">Credit</option>
            <option value="debit">Debit</option>
          </select>
        </Field>
        <Field label="Category">
          <select
            className="select"
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value })}
          >
            <option value="">All</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input
            className="input"
            type="date"
            value={form.from}
            onChange={(event) => setForm({ ...form, from: event.target.value })}
          />
        </Field>
        <Field label="To">
          <input
            className="input"
            type="date"
            value={form.to}
            onChange={(event) => setForm({ ...form, to: event.target.value })}
          />
        </Field>
        <button type="submit" className="btn brass">
          Apply
        </button>
        {activeFilterCount > 0 && (
          <button type="button" className="btn ghost" onClick={clearFilters}>
            Clear ({activeFilterCount})
          </button>
        )}
      </form>

      <Panel
        title="Ledger"
        subtitle={loading ? 'Loading postings…' : `${pagination.total} postings matched`}
        padded={false}
      >
        {loading ? (
          <div className="center-note">
            <Spinner label="Reading the ledger" />
          </div>
        ) : items.length === 0 ? (
          <div className="paper-pad">
            <EmptyState
              icon="search"
              title="No matching transactions"
              body="Try a different category, widen the dates, or clear the filters."
              action={
                <button type="button" className="btn paper-dark sm" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            />
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Account</th>
                    <th>Status</th>
                    <th className="num">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((tx) => (
                    <tr key={tx.id} className="clickable" onClick={() => setDetail(tx)}>
                      <td className="nowrap">{fmtShortDate(tx.created_at)}</td>
                      <td>
                        <div className="tx-desc">{tx.description}</div>
                        <div className="tx-meta">
                          {tx.category}
                          {tx.beneficiary ? ` · ${tx.beneficiary.nickname || tx.beneficiary.name}` : ''}
                        </div>
                      </td>
                      <td className="nowrap muted small">{maskAccount(tx.account?.account_number)}</td>
                      <td>
                        <StatusBadge kind="tx" status={tx.status} />
                      </td>
                      <td className={`num ${tx.type === 'credit' ? 'amount-credit' : 'amount-debit'}`}>
                        {tx.type === 'credit' ? '+' : '−'}
                        {inr(tx.amount)}
                      </td>
                      <td className="right">
                        {tx.type === 'debit' && tx.status === 'success' && (
                          <button
                            type="button"
                            className="btn sm paper-ghost"
                            onClick={(event) => {
                              event.stopPropagation();
                              openSplit(tx);
                            }}
                          >
                            <Icon name="split" size={13} />
                            Split
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>
                Showing {offset + 1}–{offset + items.length} of {pagination.total}
              </span>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn sm paper-ghost"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - LIMIT))}
                >
                  <Icon name="chevronLeft" size={14} />
                  Previous
                </button>
                <button
                  type="button"
                  className="btn sm paper-ghost"
                  disabled={!pagination.has_more}
                  onClick={() => setOffset(offset + LIMIT)}
                >
                  Next
                  <Icon name="chevronRight" size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Transaction detail"
        subtitle={detail ? `Ref ${shortId(detail.id)}` : ''}
        footer={
          detail && (
            <>
              <button type="button" className="btn paper-ghost" onClick={() => setDetail(null)}>
                Close
              </button>
              {detail.type === 'debit' && detail.status === 'success' && (
                <button type="button" className="btn paper-dark" onClick={() => openSplit(detail)}>
                  <Icon name="split" size={14} />
                  Split this payment
                </button>
              )}
            </>
          )
        }
      >
        {detail && (
          <div className="stack">
            <div className="receipt">
              <div className="caps">Amount</div>
              <div
                className="receipt-amount"
                style={{ color: detail.type === 'credit' ? '#1f6b4f' : '#a33b28' }}
              >
                {detail.type === 'credit' ? '+' : '−'}
                {inr(detail.amount)}
              </div>
              <div className="tx-meta" style={{ marginTop: 4 }}>
                {fmtDateTime(detail.created_at)}
              </div>
            </div>

            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">Description</span>
                <span className="kv-val">{detail.description}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Category</span>
                <span className="kv-val">{detail.category}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Type</span>
                <span className="kv-val">
                  <Badge tone={detail.type === 'credit' ? 'green' : 'red'}>{detail.type}</Badge>
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Status</span>
                <span className="kv-val">
                  <StatusBadge kind="tx" status={detail.status} />
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Account</span>
                <span className="kv-val mono">{maskAccount(detail.account?.account_number)}</span>
              </div>
              {detail.beneficiary && (
                <div className="kv-row">
                  <span className="kv-key">Payee</span>
                  <span className="kv-val">{detail.beneficiary.nickname || detail.beneficiary.name}</span>
                </div>
              )}
              <div className="kv-row">
                <span className="kv-key">Reference</span>
                <span className="kv-val mono tiny">{detail.id}</span>
              </div>
            </div>

            {detail.type === 'debit' && detail.status === 'success' && (
              <div className="notice">
                <Icon name="info" size={14} />
                <span>
                  Split-wise can divide this debit among friends. App users get an in-app share; external contacts get
                  a read-only link.
                </span>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <SplitModal
        open={Boolean(splitTx)}
        transaction={splitTx}
        onClose={() => setSplitTx(null)}
        onCreated={(split) => {
          setSplitTx(null);
          navigate(`/split-wise/${split.id}`);
        }}
      />
    </div>
  );
}
