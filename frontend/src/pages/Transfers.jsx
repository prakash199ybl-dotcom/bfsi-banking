import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, inr, maskAccount, shortId } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorNote,
  Field,
  FullLoader,
  Modal,
  PageHeader,
  Panel,
  RiskSummary,
  Spinner,
} from '../components/ui';
import { Icon } from '../components/icons';
import SplitModal from '../components/SplitModal';

const EMPTY_FORM = {
  from_account_id: '',
  mode: 'beneficiary',
  beneficiary_id: '',
  to_account_number: '',
  to_name: '',
  amount: '',
  note: '',
};

export default function Transfers() {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [accounts, setAccounts] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState(EMPTY_FORM);
  const [step, setStep] = useState('form');
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [splitTx, setSplitTx] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function loadBase() {
    const [accountData, beneficiaryData, txData] = await Promise.all([
      api('/accounts'),
      api('/beneficiaries'),
      api('/transactions?type=debit&category=Transfer&limit=5'),
    ]);
    setAccounts(accountData.accounts);
    setBeneficiaries(beneficiaryData.beneficiaries);
    setRecent(txData.items);
    return accountData.accounts;
  }

  useEffect(() => {
    let alive = true;
    loadBase()
      .then((list) => {
        if (!alive) return;
        const benId = new URLSearchParams(location.search).get('beneficiary');
        setForm((current) => ({
          ...current,
          from_account_id: list[0]?.id || '',
          ...(benId ? { mode: 'beneficiary', beneficiary_id: benId } : {}),
        }));
      })
      .catch((err) => notify(err.message, 'danger', 'Transfers'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [location.search, notify]);

  if (loading) return <FullLoader label="Opening the transfer desk…" />;

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm(accountId) {
    setForm({ ...EMPTY_FORM, from_account_id: accountId || accounts[0]?.id || '' });
    setStep('form');
    setChallenge(null);
    setCode('');
    setError('');
  }

  function validate() {
    if (!form.from_account_id) return 'Choose a source account';
    if (!(Number(form.amount) > 0)) return 'Enter an amount greater than zero';
    if (form.mode === 'beneficiary') {
      if (!form.beneficiary_id) return 'Choose a saved beneficiary';
    } else {
      if (!/^\d{9,18}$/.test(form.to_account_number.trim())) return 'Account number must be 9–18 digits';
      if (form.to_name.trim().length < 2) return 'Enter the payee name';
    }
    return '';
  }

  async function submit(event) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        from_account_id: form.from_account_id,
        amount: Number(form.amount),
        note: form.note.trim() || undefined,
      };
      if (form.mode === 'beneficiary') {
        payload.beneficiary_id = form.beneficiary_id;
      } else {
        payload.to_account_number = form.to_account_number.trim();
        payload.to_name = form.to_name.trim();
      }
      const response = await api('/transfers', { method: 'POST', body: payload });
      if (response.status === 'otp_required') {
        setChallenge(response);
        setStep('otp');
        setCode('');
        notify(response.message, 'warning', 'Extra verification');
        return;
      }
      setResult(response);
      notify(`₹${Number(response.transaction.amount).toLocaleString('en-IN')} sent successfully.`, 'info', 'Transfer complete');
      await loadBase();
      resetForm(form.from_account_id);
    } catch (err) {
      setError(err.message);
      if (err.data?.details?.risk) notify(err.message, 'danger', 'Fraud monitoring');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await api('/transfers/confirm', { method: 'POST', body: { code: code.trim() } });
      setResult(response);
      notify('Transfer confirmed and posted to the ledger.', 'info', 'Transfer complete');
      await loadBase();
      resetForm(form.from_account_id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const selectedBeneficiary = beneficiaries.find((beneficiary) => beneficiary.id === form.beneficiary_id);
  const sourceAccount = accounts.find((account) => account.id === form.from_account_id);

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Money"
        title="Transfers"
        subtitle="Every payment is scored for fraud in real time. Medium-risk transfers need an email code; high-risk ones are blocked."
        actions={
          <Link to="/beneficiaries" className="btn ghost">
            <Icon name="users" size={15} />
            Beneficiaries
          </Link>
        }
      />

      {user?.kyc_status !== 'verified' && (
        <div className="notice dark">
          <Icon name="alert" size={15} />
          <span>
            Your KYC is {user?.kyc_status || 'pending'} — transfers are capped at ₹10,000 until the compliance desk
            verifies your documents.
          </span>
        </div>
      )}

      <div className="grid grid-2-1">
        <div className="stack-lg">
          {step === 'otp' ? (
            <Panel title="Confirm this transfer" subtitle="Additional verification is required by the fraud engine">
              <form onSubmit={confirm}>
                <ErrorNote>{error}</ErrorNote>
                <RiskSummary risk={challenge?.risk} />
                {challenge?.demo_otp ? (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <Icon name="mail" size={14} />
                    <span>
                      Demo account: use confirmation code <strong>{challenge.demo_otp}</strong>.
                    </span>
                  </div>
                ) : (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <Icon name="mail" size={14} />
                    <span>
                      A 6-digit confirmation code was sent to <strong>{challenge?.email}</strong>. If SMTP is not
                      configured, it is printed in the backend terminal — look for “confirmation code is …”.
                    </span>
                  </div>
                )}
                <Field label="Confirmation code" htmlFor="transfer-code" required>
                  <input
                    id="transfer-code"
                    className="input code-input"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                  />
                </Field>
                <div className="row wrap">
                  <button type="submit" className="btn paper-dark" disabled={busy || code.length !== 6}>
                    {busy ? <Spinner label="Confirming" /> : 'Confirm transfer'}
                  </button>
                  <button type="button" className="btn paper-ghost" onClick={() => resetForm(form.from_account_id)}>
                    Start over
                  </button>
                </div>
              </form>
            </Panel>
          ) : (
            <Panel title="Send money" subtitle="Simulated transfer — balances move instantly in this demo">
              <form onSubmit={submit}>
                <ErrorNote>{error}</ErrorNote>
                <div className="form-grid">
                  <Field label="From account" htmlFor="from-account" required>
                    <select
                      id="from-account"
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
                    <Field label="Beneficiary" htmlFor="beneficiary" required className="full">
                      <select
                        id="beneficiary"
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
                      <Field label="Account number" htmlFor="to-account" required>
                        <input
                          id="to-account"
                          className="input"
                          inputMode="numeric"
                          value={form.to_account_number}
                          onChange={(event) => update('to_account_number', event.target.value.replace(/\D/g, ''))}
                          placeholder="9–18 digits"
                        />
                      </Field>
                      <Field label="Payee name" htmlFor="to-name" required>
                        <input
                          id="to-name"
                          className="input"
                          value={form.to_name}
                          onChange={(event) => update('to_name', event.target.value)}
                          placeholder="Recipient name"
                        />
                      </Field>
                    </>
                  )}

                  <Field
                    label="Amount (₹)"
                    htmlFor="amount"
                    required
                    hint={sourceAccount ? `Available ${inr(sourceAccount.balance)}` : undefined}
                  >
                    <input
                      id="amount"
                      className="input"
                      type="number"
                      min="1"
                      step="0.01"
                      value={form.amount}
                      onChange={(event) => update('amount', event.target.value)}
                      placeholder="0.00"
                    />
                    <span className="amount-chips">
                      {[500, 1000, 2000, 5000].map((value) => (
                        <button
                          key={value}
                          type="button"
                          className="chip-btn"
                          onClick={() => update('amount', String(value))}
                        >
                          {inr(value)}
                        </button>
                      ))}
                    </span>
                  </Field>
                  <Field label="Note" htmlFor="note" hint="Optional, max 140 characters">
                    <input
                      id="note"
                      className="input"
                      maxLength={140}
                      value={form.note}
                      onChange={(event) => update('note', event.target.value)}
                      placeholder="Dinner, rent, gifts…"
                    />
                  </Field>
                </div>

                {selectedBeneficiary && (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <Icon name="send" size={14} />
                    <span>
                      Sending to <strong>{selectedBeneficiary.nickname || selectedBeneficiary.name}</strong> —{' '}
                      {maskAccount(selectedBeneficiary.account_number)}. A saved beneficiary added in the last 24 hours
                      raises the fraud score.
                    </span>
                  </div>
                )}

                <button type="submit" className="btn paper-dark" disabled={busy}>
                  {busy ? <Spinner label="Scoring transfer" /> : 'Review and send'}
                </button>
              </form>
            </Panel>
          )}

          <Panel title="How the fraud check works" subtitle="Scores are computed before any money moves">
            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">0–39 · Allow</span>
                <span className="kv-val">
                  <Badge tone="green">Posts instantly</Badge>
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">40–69 · Confirm</span>
                <span className="kv-val">
                  <Badge tone="amber">Email code required</Badge>
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">70–100 · Block</span>
                <span className="kv-val">
                  <Badge tone="red">Stopped and alerted</Badge>
                </span>
              </div>
            </div>
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Signals: amounts over 3–5× your average, new payees, the first transfer, rapid repeats, and unusual
              hours all add to the score.
            </p>
          </Panel>
        </div>

        <div className="stack-lg">
          <Panel title="Your accounts">
            {accounts.map((account) => (
              <div key={account.id} className="account-row">
                <div>
                  <div className="tx-desc">{account.account_type} account</div>
                  <div className="tx-meta mono">{maskAccount(account.account_number)}</div>
                </div>
                <div className="right">
                  <div className="amount-credit">{inr(account.balance)}</div>
                </div>
              </div>
            ))}
          </Panel>

          <Panel title="Saved payees" action={<Link to="/beneficiaries" className="btn link">Manage</Link>}>
            {beneficiaries.length === 0 ? (
              <EmptyState
                icon="users"
                title="No saved payees"
                body="Add a beneficiary or type an account number for a one-off transfer."
              />
            ) : (
              <div className="list-rows">
                {beneficiaries.map((beneficiary) => (
                  <div key={beneficiary.id} className="list-row">
                    <span className="icon-bubble dark">
                      <Icon name="user" size={15} />
                    </span>
                    <div className="row-main">
                      <div className="row-title">{beneficiary.nickname || beneficiary.name}</div>
                      <div className="row-sub mono">{maskAccount(beneficiary.account_number)}</div>
                    </div>
                    <button
                      type="button"
                      className="btn sm paper-ghost"
                      onClick={() => {
                        update('mode', 'beneficiary');
                        update('beneficiary_id', beneficiary.id);
                      }}
                    >
                      Use
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Recent transfers" action={<Link to="/transactions" className="btn link">Ledger</Link>}>
            {recent.length === 0 ? (
              <div className="center-note">No transfers yet.</div>
            ) : (
              <div className="list-rows">
                {recent.map((tx) => (
                  <div key={tx.id} className="list-row">
                    <span className="icon-bubble red">
                      <Icon name="arrowUpRight" size={15} />
                    </span>
                    <div className="row-main">
                      <div className="row-title">{tx.description}</div>
                      <div className="row-sub">{fmtDate(tx.created_at)}</div>
                    </div>
                    <span className="amount-debit">{inr(tx.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Modal
        open={Boolean(result)}
        onClose={() => setResult(null)}
        title="Transfer complete"
        subtitle="Posted to the demo ledger"
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setResult(null)}>
              Done
            </button>
            <button
              type="button"
              className="btn paper-ghost"
              onClick={() => {
                setResult(null);
                navigate('/transactions');
              }}
            >
              View ledger
            </button>
            <button
              type="button"
              className="btn paper-dark"
              onClick={() => {
                setSplitTx(result.transaction);
                setResult(null);
              }}
            >
              <Icon name="split" size={14} />
              Split this payment
            </button>
          </>
        }
      >
        {result && (
          <div className="stack">
            <div className="receipt">
              <div className="caps">Amount sent</div>
              <div className="receipt-amount">{inr(result.transaction.amount)}</div>
              <div className="row wrap" style={{ marginTop: 8 }}>
                <Badge tone={result.recipient?.internal ? 'green' : 'brass'}>
                  {result.recipient?.internal ? 'Internal account' : 'External account'}
                </Badge>
                <span className="tiny muted">Ref {shortId(result.transaction.id)}</span>
              </div>
            </div>
            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">Payee</span>
                <span className="kv-val">{result.recipient?.name}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Account</span>
                <span className="kv-val mono">{maskAccount(result.recipient?.account_number)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">New balance</span>
                <span className="kv-val">{inr(result.balance)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Category</span>
                <span className="kv-val">{result.transaction.category}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Status</span>
                <span className="kv-val">
                  <Badge tone="green">Success</Badge>
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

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
