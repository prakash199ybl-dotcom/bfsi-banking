import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { fmtDate, initials, maskAccount } from '../lib/format';
import {
  EmptyState,
  ErrorNote,
  Field,
  FullLoader,
  Modal,
  PageHeader,
  Panel,
  Spinner,
} from '../components/ui';
import { Icon } from '../components/icons';

const EMPTY = { name: '', account_number: '', nickname: '' };

export default function Beneficiaries() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let alive = true;
    api('/beneficiaries')
      .then((data) => {
        if (alive) setItems(data.beneficiaries);
      })
      .catch((err) => notify(err.message, 'danger', 'Beneficiaries'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [notify]);

  async function add(event) {
    event.preventDefault();
    if (!/^\d{9,18}$/.test(form.account_number.trim())) {
      setError('Account number must be 9–18 digits');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('/beneficiaries', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          account_number: form.account_number.trim(),
          nickname: form.nickname.trim() || undefined,
        },
      });
      setItems((list) => [result.beneficiary, ...list]);
      setForm(EMPTY);
      notify(`${result.beneficiary.name} added to your payees.`, 'info', 'Beneficiary saved');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!target) return;
    setRemoving(true);
    try {
      await api(`/beneficiaries/${target.id}`, { method: 'DELETE' });
      setItems((list) => list.filter((item) => item.id !== target.id));
      notify('Beneficiary removed.', 'info', 'Payee deleted');
      setTarget(null);
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setRemoving(false);
    }
  }

  if (loading) return <FullLoader label="Fetching saved payees…" />;

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Money"
        title="Beneficiaries"
        subtitle="Saved payees skip the account-number step. New ones added today carry extra fraud weight on their first transfer."
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() => navigate('/transfers')}
          >
            <Icon name="send" size={15} />
            Go to transfers
          </button>
        }
      />

      <div className="grid grid-2-1">
        <Panel
          title="Saved payees"
          subtitle={`${items.length} in your address book`}
          padded={false}
        >
          {items.length === 0 ? (
            <div className="paper-pad">
              <EmptyState
                icon="users"
                title="No beneficiaries yet"
                body="Add someone on the right, or send a one-off transfer by typing an account number."
              />
            </div>
          ) : (
            <div style={{ padding: '8px 22px 14px' }}>
              {items.map((beneficiary) => (
                <div key={beneficiary.id} className="list-row">
                  <span className="icon-bubble dark">{initials(beneficiary.name)}</span>
                  <div className="row-main">
                    <div className="row-title">
                      {beneficiary.name}
                      {beneficiary.nickname ? <span className="muted small"> · {beneficiary.nickname}</span> : null}
                    </div>
                    <div className="row-sub mono">
                      {maskAccount(beneficiary.account_number)} · added {fmtDate(beneficiary.created_at)}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn sm paper-ghost"
                      onClick={() => navigate(`/transfers?beneficiary=${beneficiary.id}`)}
                    >
                      <Icon name="send" size={13} />
                      Send
                    </button>
                    <button
                      type="button"
                      className="icon-btn paper"
                      aria-label={`Remove ${beneficiary.name}`}
                      title="Remove"
                      onClick={() => setTarget(beneficiary)}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <div className="stack-lg">
          <Panel title="Add a beneficiary">
            <form onSubmit={add}>
              <ErrorNote>{error}</ErrorNote>
              <Field label="Full name" htmlFor="ben-name" required>
                <input
                  id="ben-name"
                  className="input"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="As per their bank record"
                  minLength={2}
                  maxLength={120}
                  required
                />
              </Field>
              <Field label="Account number" htmlFor="ben-account" required hint="9–18 digits, no spaces">
                <input
                  id="ben-account"
                  className="input"
                  inputMode="numeric"
                  value={form.account_number}
                  onChange={(event) =>
                    setForm({ ...form, account_number: event.target.value.replace(/\D/g, '').slice(0, 18) })
                  }
                  placeholder="442100000002"
                  required
                />
              </Field>
              <Field label="Nickname" htmlFor="ben-nickname" hint="Shown in the payee picker">
                <input
                  id="ben-nickname"
                  className="input"
                  value={form.nickname}
                  onChange={(event) => setForm({ ...form, nickname: event.target.value })}
                  placeholder="Optional"
                  maxLength={60}
                />
              </Field>
              <button type="submit" className="btn paper-dark block" disabled={busy}>
                {busy ? <Spinner label="Saving" /> : 'Save beneficiary'}
              </button>
            </form>
          </Panel>

          <Panel title="Good to know">
            <div className="kv">
              <div className="kv-row">
                <span className="kv-key">Same-account guard</span>
                <span className="kv-val">Blocked automatically</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Duplicate accounts</span>
                <span className="kv-val">Not allowed</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Simulated funds</span>
                <span className="kv-val">No real money moves</span>
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Remove beneficiary"
        subtitle={target ? `${target.name} · ${maskAccount(target.account_number)}` : ''}
        footer={
          <>
            <button type="button" className="btn paper-ghost" onClick={() => setTarget(null)}>
              Keep
            </button>
            <button type="button" className="btn paper-dark" onClick={remove} disabled={removing}>
              {removing ? <Spinner label="Removing" /> : 'Remove payee'}
            </button>
          </>
        }
      >
        <p className="small" style={{ color: 'var(--ink-soft)' }}>
          Removing this payee does not affect past transactions. Future transfers will need the account number again.
        </p>
      </Modal>
    </div>
  );
}
