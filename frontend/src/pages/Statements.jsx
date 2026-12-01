import { useEffect, useState } from 'react';
import { api, downloadFile } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, fmtShortDate, inr, maskAccount, monthStartISO, todayISO } from '../lib/format';
import { Field, FullLoader, PageHeader, Panel, Spinner, StatusBadge } from '../components/ui';
import { Icon } from '../components/icons';

function daysAgoISO(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export default function Statements() {
  const { notify } = useToast();

  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState('');
  const [from, setFrom] = useState(monthStartISO());
  const [to, setTo] = useState(todayISO());
  const [format, setFormat] = useState('pdf');
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api('/accounts')
      .then((data) => {
        if (!alive) return;
        setAccounts(data.accounts);
        setAccountId(data.accounts[0]?.id || '');
      })
      .catch((err) => notify(err.message, 'danger', 'Statements'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [notify]);

  useEffect(() => {
    if (!accountId) return undefined;
    let alive = true;
    api(`/accounts/${accountId}`)
      .then((data) => {
        if (alive) setDetail(data.account);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [accountId]);

  if (loading) return <FullLoader label="Preparing statement stationery…" />;

  async function download() {
    if (!accountId) {
      notify('Choose an account first.', 'warning');
      return;
    }
    if (new Date(from) > new Date(to)) {
      notify('Start date must be before end date.', 'warning');
      return;
    }
    setBusy(true);
    try {
      const query = new URLSearchParams({ account_id: accountId, from, to, format });
      const filename = await downloadFile(
        `/statements?${query.toString()}`,
        format === 'csv' ? 'statement.csv' : 'statement.pdf'
      );
      notify(`Downloaded ${filename}.`, 'info', 'Statement ready');
    } catch (err) {
      notify(err.message, 'danger', 'Download failed');
    } finally {
      setBusy(false);
    }
  }

  const account = accounts.find((item) => item.id === accountId);

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Money"
        title="Statements"
        subtitle="Generate a bank-style statement from the simulated ledger. PDF for reading, CSV for spreadsheets."
      />

      <div className="grid grid-2-1">
        <Panel title="Build a statement" subtitle="Pick an account and a date range">
          <div className="form-grid">
            <Field label="Account" htmlFor="stmt-account" required className="full">
              <select
                id="stmt-account"
                className="select"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
              >
                {accounts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.account_type} · {maskAccount(item.account_number)} · {inr(item.balance)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="From" htmlFor="stmt-from" required>
              <input
                id="stmt-from"
                className="input"
                type="date"
                value={from}
                max={to}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
            <Field label="To" htmlFor="stmt-to" required>
              <input
                id="stmt-to"
                className="input"
                type="date"
                value={to}
                min={from}
                max={todayISO()}
                onChange={(event) => setTo(event.target.value)}
              />
            </Field>
          </div>

          <div className="amount-chips" style={{ marginBottom: 16 }}>
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setFrom(monthStartISO());
                setTo(todayISO());
              }}
            >
              This month
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setFrom(daysAgoISO(30));
                setTo(todayISO());
              }}
            >
              Last 30 days
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setFrom(daysAgoISO(90));
                setTo(todayISO());
              }}
            >
              Last 3 months
            </button>
          </div>

          <Field label="Format">
            <div className="segmented" style={{ height: 38 }}>
              <button type="button" className={format === 'pdf' ? 'active' : ''} onClick={() => setFormat('pdf')}>
                PDF
              </button>
              <button type="button" className={format === 'csv' ? 'active' : ''} onClick={() => setFormat('csv')}>
                CSV
              </button>
            </div>
          </Field>

          <button type="button" className="btn paper-dark block" onClick={download} disabled={busy}>
            {busy ? <Spinner label="Generating" /> : (
              <>
                <Icon name="download" size={15} />
                Download {format.toUpperCase()}
              </>
            )}
          </button>

          <div className="notice" style={{ marginTop: 14 }}>
            <Icon name="info" size={14} />
            <span>
              Statements use demo transactions only. Opening and closing balances are derived from the ledger for the
              selected range.
            </span>
          </div>
        </Panel>

        <Panel
          title="Account preview"
          subtitle={account ? `${account.account_type} · ${maskAccount(account.account_number)}` : ''}
        >
          {account ? (
            <>
              <div className="doc-preview" style={{ marginBottom: 14 }}>
                <div className="doc-label">Current balance</div>
                <div className="receipt-amount" style={{ fontSize: 28 }}>
                  {inr(account.balance)}
                </div>
                <div className="tiny muted">Opened {fmtDate(account.created_at)}</div>
              </div>

              {detail?.recent_transactions?.length ? (
                <div className="list-rows">
                  {detail.recent_transactions.slice(0, 6).map((tx) => (
                    <div key={tx.id} className="list-row">
                      <span className={`icon-bubble ${tx.type === 'credit' ? 'green' : 'red'}`}>
                        <Icon name={tx.type === 'credit' ? 'arrowDownLeft' : 'arrowUpRight'} size={14} />
                      </span>
                      <div className="row-main">
                        <div className="row-title">{tx.description}</div>
                        <div className="row-sub">
                          {fmtShortDate(tx.created_at)} · {tx.category}
                        </div>
                      </div>
                      <div className="right">
                        <span className={tx.type === 'credit' ? 'amount-credit' : 'amount-debit'}>
                          {inr(tx.amount)}
                        </span>
                        <div>
                          <StatusBadge kind="tx" status={tx.status} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="center-note">No recent postings.</div>
              )}

              <p className="tiny muted mt-16">
                The downloadable statement covers {fmtDate(from)} to {fmtDate(to)}.
              </p>
            </>
          ) : (
            <div className="center-note">Choose an account to preview.</div>
          )}
        </Panel>
      </div>
    </div>
  );
}
