import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, fmtDateTime, humanFrequency, inr, maskAccount } from '../lib/format';
import {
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
} from '../components/ui';
import { Icon } from '../components/icons';

function defaultStart() {
  const date = new Date(Date.now() + 86400000);
  date.setHours(10, 0, 0, 0);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

const EMPTY = {
  from_account_id: '',
  mode: 'beneficiary',
  beneficiary_id: '',
  to_account_number: '',
  to_name: '',
  amount: '',
  note: '',
  frequency: 'monthly',
  start_at: defaultStart(),
};

export default function Scheduled() {
  const { notify } = useToast();

  const [items, setItems] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [loading, setLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);

  async function load() {
    const [scheduleData, accountData, beneficiaryData] = await Promise.all([
      api('/scheduled-transfers'),
      api('/accounts'),
      api('/beneficiaries'),
    ]);
    setItems(scheduleData.items);
    setAccounts(accountData.accounts);
    setBeneficiaries(beneficiaryData.beneficiaries);
    return accountData.accounts;
  }

  useEffect(() => {
    let alive = true;
    load()
      .then((list) => {
        if (alive) setForm((current) => ({ ...current, from_account_id: list[0]?.id || '' }));
      })
      .catch((err) => notify(err.message, 'danger', 'Scheduled transfers'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [notify]);

  if (loading) return <FullLoader label="Loading your schedules…" />;

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function create(event) {
    event.preventDefault();
    if (form.mode === 'beneficiary' && !form.beneficiary_id) {
      setError('Choose a saved beneficiary');
      return;
    }
    if (form.mode === 'new' && (!/^\d{9,18}$/.test(form.to_account_number.trim()) || form.to_name.trim().length < 2)) {
      setError('Enter a valid account number and payee name');
      return;
    }
    if (!(Number(form.amount) > 0)) {
      setError('Enter an amount greater than zero');
      return;
    }
    const startAt = new Date(form.start_at);
    if (Number.isNaN(startAt.getTime()) || startAt.getTime() <= Date.now()) {
      setError('Pick a start date in the future');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const payload = {
        from_account_id: form.from_account_id,
        amount: Number(form.amount),
        note: form.note.trim() || undefined,
        frequency: form.frequency,
        start_at: startAt.toISOString(),
      };
      if (form.mode === 'beneficiary') {
        payload.beneficiary_id = form.beneficiary_id;
      } else {
        payload.to_account_number = form.to_account_number.trim();
        payload.to_name = form.to_name.trim();
      }
      const result = await api('/scheduled-transfers', { method: 'POST', body: payload });
      setItems((list) => [result.schedule, ...list]);
      setOpen(false);
      setForm({ ...EMPTY, from_account_id: form.from_account_id, start_at: defaultStart() });
      notify('Schedule created. The runner checks every minute.', 'info', 'Scheduled transfer');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function change(item, action) {
    setActionId(item.id);
    try {
      const result = await api(`/scheduled-transfers/${item.id}/${action}`, { method: 'PATCH' });
      setItems((list) => list.map((row) => (row.id === item.id ? result.schedule : row)));
      notify(`Schedule ${action === 'pause' ? 'paused' : 'resumed'}.`, 'info', 'Scheduled transfer');
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setActionId('');
    }
  }

  async function cancel() {
    if (!cancelTarget) return;
    setActionId(cancelTarget.id);
    try {
      const result = await api(`/scheduled-transfers/${cancelTarget.id}`, { method: 'DELETE' });
      setItems((list) => list.map((row) => (row.id === cancelTarget.id ? result.schedule : row)));
      notify('Schedule cancelled.', 'info', 'Scheduled transfer');
      setCancelTarget(null);
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setActionId('');
    }
  }

  const active = items.filter((item) => item.status === 'active');
  const paused = items.filter((item) => item.status === 'paused');
  const activeTotal = active.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Money"
        title="Scheduled transfers"
        subtitle="Recurring rent, SIP-style savings or one-time future payments. The runner executes due items about once a minute."
        actions={
          <button type="button" className="btn brass" onClick={() => setOpen(true)}>
            <Icon name="plus" size={15} />
            New schedule
          </button>
        }
      />

      <div className="grid grid-3">
        <StatCard label="Active schedules" icon="play" value={active.length} hint="Running automatically" />
        <StatCard label="Paused" icon="pause" value={paused.length} hint="Resume any time" />
        <StatCard
          label="Committed per cycle"
          icon="calendar"
          value={inr(activeTotal)}
          hint="Sum of active schedule amounts"
        />
      </div>

      <Panel title="All schedules" subtitle="Pause, resume or cancel without losing the history" padded={false}>
        {items.length === 0 ? (
          <div className="paper-pad">
            <EmptyState
              icon="calendar"
              title="Nothing scheduled"
              body="Create a recurring transfer to automate rent or savings."
              action={
                <button type="button" className="btn paper-dark sm" onClick={() => setOpen(true)}>
                  Create schedule
                </button>
              }
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Payee</th>
                  <th>Amount</th>
                  <th>Cadence</th>
                  <th>Next run</th>
                  <th>Status</th>
                  <th>Runs</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="tx-desc">{item.to_name}</div>
                      <div className="tx-meta mono">{maskAccount(item.to_account_number)}</div>
                    </td>
                    <td className="num amount-debit">{inr(item.amount)}</td>
                    <td>
                      <div className="small">{humanFrequency(item.frequency)}</div>
                      {item.note && <div className="tx-meta">{item.note}</div>}
                    </td>
                    <td className="nowrap">
                      {item.status === 'completed' || item.status === 'cancelled' ? '—' : fmtDateTime(item.next_run_at)}
                      {item.last_run_at && (
                        <div className="tx-meta">last {fmtDate(item.last_run_at)}</div>
                      )}
                    </td>
                    <td>
                      <StatusBadge kind="schedule" status={item.status} />
                      {item.failure_reason && <div className="tx-meta" style={{ color: '#a33b28' }}>{item.failure_reason}</div>}
                    </td>
                    <td className="num">{item.run_count}</td>
                    <td className="right">
                      <div className="row" style={{ gap: 5, justifyContent: 'flex-end' }}>
                        {item.status === 'active' && (
                          <button
                            type="button"
                            className="btn sm paper-ghost"
                            onClick={() => change(item, 'pause')}
                            disabled={actionId === item.id}
                          >
                            <Icon name="pause" size={13} />
                            Pause
                          </button>
                        )}
                        {item.status === 'paused' && (
                          <button
                            type="button"
                            className="btn sm paper-ghost"
                            onClick={() => change(item, 'resume')}
                            disabled={actionId === item.id}
                          >
                            <Icon name="play" size={13} />
                            Resume
                          </button>
                        )}
                        {(item.status === 'active' || item.status === 'paused') && (
                          <button
                            type="button"
                            className="icon-btn paper"
                            aria-label="Cancel schedule"
                            title="Cancel"
                            onClick={() => setCancelTarget(item)}
                          >
                            <Icon name="trash" size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="New scheduled transfer"
        subtitle="Date must be in the future"
        wide
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="submit" form="schedule-form" className="btn paper-dark" disabled={busy}>
              {busy ? <Spinner label="Saving" /> : 'Create schedule'}
            </button>
          </>
        }
      >
        <form id="schedule-form" onSubmit={create}>
          <ErrorNote>{error}</ErrorNote>
          <div className="form-grid">
            <Field label="From account" htmlFor="sched-account" required>
              <select
                id="sched-account"
                className="select"
                value={form.from_account_id}
                onChange={(event) => update('from_account_id', event.target.value)}
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {maskAccount(account.account_number)} · {inr(account.balance)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Payee type">
              <div className="segmented" style={{ height: 37 }}>
                <button
                  type="button"
                  className={form.mode === 'beneficiary' ? 'active' : ''}
                  onClick={() => update('mode', 'beneficiary')}
                >
                  Saved
                </button>
                <button
                  type="button"
                  className={form.mode === 'new' ? 'active' : ''}
                  onClick={() => update('mode', 'new')}
                >
                  New account
                </button>
              </div>
            </Field>

            {form.mode === 'beneficiary' ? (
              <Field label="Beneficiary" htmlFor="sched-ben" required className="full">
                <select
                  id="sched-ben"
                  className="select"
                  value={form.beneficiary_id}
                  onChange={(event) => update('beneficiary_id', event.target.value)}
                >
                  <option value="">Choose a saved payee…</option>
                  {beneficiaries.map((beneficiary) => (
                    <option key={beneficiary.id} value={beneficiary.id}>
                      {beneficiary.nickname ? `${beneficiary.nickname} — ` : ''}
                      {beneficiary.name} · {maskAccount(beneficiary.account_number)}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <>
                <Field label="Account number" htmlFor="sched-to" required>
                  <input
                    id="sched-to"
                    className="input"
                    inputMode="numeric"
                    value={form.to_account_number}
                    onChange={(event) =>
                      update('to_account_number', event.target.value.replace(/\D/g, '').slice(0, 18))
                    }
                    placeholder="9–18 digits"
                  />
                </Field>
                <Field label="Payee name" htmlFor="sched-name" required>
                  <input
                    id="sched-name"
                    className="input"
                    value={form.to_name}
                    onChange={(event) => update('to_name', event.target.value)}
                    placeholder="Recipient name"
                  />
                </Field>
              </>
            )}

            <Field label="Amount (₹)" htmlFor="sched-amount" required>
              <input
                id="sched-amount"
                className="input"
                type="number"
                min="1"
                step="0.01"
                value={form.amount}
                onChange={(event) => update('amount', event.target.value)}
                placeholder="0.00"
              />
            </Field>
            <Field label="Frequency" htmlFor="sched-freq">
              <select
                id="sched-freq"
                className="select"
                value={form.frequency}
                onChange={(event) => update('frequency', event.target.value)}
              >
                <option value="once">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </Field>
            <Field label="First run" htmlFor="sched-start" required>
              <input
                id="sched-start"
                className="input"
                type="datetime-local"
                value={form.start_at}
                onChange={(event) => update('start_at', event.target.value)}
              />
            </Field>
            <Field label="Note" htmlFor="sched-note" hint="Optional">
              <input
                id="sched-note"
                className="input"
                value={form.note}
                maxLength={140}
                onChange={(event) => update('note', event.target.value)}
                placeholder="Monthly rent"
              />
            </Field>
          </div>
          <div className="notice">
            <Icon name="info" size={14} />
            <span>
              Scheduled transfers run through the same fraud checks as manual transfers. If a run fails, the schedule
              pauses with the reason recorded.
            </span>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel schedule"
        subtitle={cancelTarget ? `${cancelTarget.to_name} · ${inr(cancelTarget.amount)}` : ''}
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setCancelTarget(null)}>
              Keep schedule
            </button>
            <button
              type="button"
              className="btn paper-dark"
              onClick={cancel}
              disabled={actionId === cancelTarget?.id}
            >
              Cancel transfer
            </button>
          </>
        }
      >
        <p className="small" style={{ color: 'var(--ink-soft)' }}>
          No further runs will execute. Past transfers stay in your ledger.
        </p>
      </Modal>
    </div>
  );
}
