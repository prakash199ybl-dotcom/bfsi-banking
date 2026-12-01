import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { fmtDate, inr } from '../lib/format';
import { useToast } from '../contexts/ToastContext';
import { ErrorNote, Field, Modal } from './ui';
import { Icon } from './icons';

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const splitEqually = (total, parts) => {
  if (!Number.isInteger(parts) || parts < 1) return [];
  const cents = Math.round(Number(total) * 100);
  const base = Math.floor(cents / parts);
  const extra = cents - base * parts;
  return Array.from({ length: parts }, (_, index) => (base + (index < extra ? 1 : 0)) / 100);
};

let keySeq = 0;
const blankMember = () => ({ key: ++keySeq, name: '', email: '', amount: '' });

export default function SplitModal({ open, transaction, onClose, onCreated }) {
  const { notify } = useToast();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [includeOwner, setIncludeOwner] = useState(true);
  const [members, setMembers] = useState([blankMember()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(transaction ? transaction.description.slice(0, 140) : '');
    setNote('');
    setIncludeOwner(true);
    setMembers([blankMember()]);
    setError('');
    setBusy(false);
  }, [open, transaction]);

  const total = round2(transaction?.amount || 0);
  const parts = members.length + (includeOwner ? 1 : 0);
  const shares = splitEqually(total, parts);
  const ownerShare = includeOwner ? shares[0] || 0 : 0;
  const memberAmounts = includeOwner ? shares.slice(1) : shares;
  const toCollect = round2(memberAmounts.reduce((sum, amount) => sum + amount, 0));

  function updateMember(key, field, value) {
    setMembers((list) => list.map((member) => (member.key === key ? { ...member, [field]: value } : member)));
  }

  function addMember() {
    if (members.length >= 10) return;
    setMembers((list) => [...list, blankMember()]);
  }

  function removeMember(key) {
    setMembers((list) => (list.length === 1 ? [blankMember()] : list.filter((member) => member.key !== key)));
  }

  function validate() {
    if (!transaction) return 'Pick a transaction to split';
    if (title.trim().length < 2) return 'Give the split a short title';
    if (!members.length) return 'Add at least one member';
    for (const member of members) {
      if (!member.name.trim() || member.name.trim().length < 2) return 'Every member needs a name';
      if (!EMAIL.test(member.email.trim())) return `Add a valid email for ${member.name.trim() || 'each member'}`;
    }
    const emails = members.map((member) => member.email.trim().toLowerCase());
    if (new Set(emails).size !== emails.length) return 'The same member was added twice';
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
        transaction_id: transaction.id,
        title: title.trim(),
        note: note.trim() || undefined,
        include_owner: includeOwner,
        members: members.map((member) => ({
          name: member.name.trim(),
          email: member.email.trim().toLowerCase(),
        })),
      };
      const result = await api('/splits', { method: 'POST', body: payload });
      notify('App members see it now; external contacts get an invite email.', 'info', 'Split created');
      onCreated?.(result.split);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Split this payment"
      subtitle={transaction ? `${transaction.description} · ${inr(transaction.amount)}` : ''}
      footer={
        <>
          <button type="button" className="btn paper-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="split-form" className="btn paper-dark" disabled={busy}>
            {busy ? 'Creating…' : 'Create split'}
          </button>
        </>
      }
    >
      <form id="split-form" onSubmit={submit}>
        <ErrorNote>{error}</ErrorNote>

        {transaction && (
          <div className="receipt" style={{ marginBottom: 14 }}>
            <div className="row between">
              <div>
                <div className="tiny caps">Original debit</div>
                <div className="tx-desc" style={{ marginTop: 3 }}>{transaction.description}</div>
                <div className="tx-meta">
                  {fmtDate(transaction.created_at)}
                  {transaction.category ? ` · ${transaction.category}` : ''}
                </div>
              </div>
              <div className="receipt-amount">{inr(transaction.amount)}</div>
            </div>
          </div>
        )}

        <div className="form-grid">
          <Field label="Title" htmlFor="split-title" required>
            <input
              id="split-title"
              className="input"
              value={title}
              maxLength={140}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Dinner at Toit"
            />
          </Field>
          <Field label="Note" htmlFor="split-note" hint="Optional, shown to everyone">
            <input
              id="split-note"
              className="input"
              value={note}
              maxLength={255}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Saturday dinner"
            />
          </Field>
        </div>

        <div className="row between wrap" style={{ marginBottom: 12 }}>
          <label className="checkbox-row">
            <input type="checkbox" checked={includeOwner} onChange={(event) => setIncludeOwner(event.target.checked)} />
            Include my own share in the split
          </label>
          <span className="tiny muted">Equal split · rounding adjusted by ₹0.01</span>
        </div>

        <div className="mini-label-row">
          <span>Name</span>
          <span>Email (invite)</span>
          <span>Split</span>
          <span>Share</span>
          <span />
        </div>

        {members.map((member, index) => (
          <div className="member-form-row" key={member.key}>
            <input
              className="input"
              value={member.name}
              placeholder="Name"
              onChange={(event) => updateMember(member.key, 'name', event.target.value)}
            />
            <input
              className="input"
              value={member.email}
              placeholder="friend@email.com"
              onChange={(event) => updateMember(member.key, 'email', event.target.value)}
            />
            <span className="tiny muted nowrap">Auto</span>
            <span className="tiny muted nowrap">{inr(memberAmounts[index] || 0)}</span>
            <button
              type="button"
              className="icon-btn paper"
              onClick={() => removeMember(member.key)}
              aria-label="Remove member"
              title="Remove member"
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        ))}

        <div className="row between" style={{ marginTop: 6 }}>
          <button type="button" className="btn sm paper-ghost" onClick={addMember} disabled={members.length >= 10}>
            <Icon name="plus" size={14} />
            Add member
          </button>
          <span className="tiny muted">Up to 10 members · app users matched by email</span>
        </div>

        <div className="divider" />

        <div className="split-summary">
          <div className="mini-stat">
            <div className="mini-label">Bill</div>
            <div className="mini-value">{inr(total)}</div>
          </div>
          <div className="mini-stat">
            <div className="mini-label">Members</div>
            <div className="mini-value">{members.length + (includeOwner ? 1 : 0)}</div>
          </div>
          <div className="mini-stat">
            <div className="mini-label">Your share</div>
            <div className="mini-value">{inr(includeOwner ? ownerShare : 0)}</div>
          </div>
          <div className="mini-stat">
            <div className="mini-label">To collect</div>
            <div className="mini-value">{inr(toCollect)}</div>
          </div>
        </div>

        <div className="notice" style={{ marginTop: 14 }}>
          <Icon name="info" size={14} />

          <span>
            App members see this in their Split-wise tab and can mark their share paid. External contacts get an
            email with a personal link — they mark their share paid there, and you confirm the settlement here.
          </span>
        </div>
      </form>
    </Modal>
  );
}
