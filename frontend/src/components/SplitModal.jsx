import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { fmtDate, inr } from '../lib/format';
import { useToast } from '../contexts/ToastContext';
import { ErrorNote, Field, Modal } from './ui';
import { Icon } from './icons';

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let keySeq = 0;
const blankMember = () => ({ key: ++keySeq, name: '', email: '', amount: '' });

export default function SplitModal({ open, transaction, onClose, onCreated }) {
  const { notify } = useToast();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [includeOwner, setIncludeOwner] = useState(true);
  const [mode, setMode] = useState('equal');
  const [members, setMembers] = useState([blankMember()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(transaction ? transaction.description.slice(0, 140) : '');
    setNote('');
    setIncludeOwner(true);
    setMode('equal');
    setMembers([blankMember()]);
    setError('');
    setBusy(false);
  }, [open, transaction]);

  const total = round2(transaction?.amount || 0);
  const parts = members.length + (includeOwner ? 1 : 0);
  const base = parts > 0 ? Math.floor((total * 100) / parts) / 100 : 0;
  const remainder = round2(total - base * parts);
  const equalOwnerShare = includeOwner ? round2(base + remainder) : 0;

  const memberAmounts = members.map((_, index) => {
    if (mode === 'custom') return round2(Number(members[index].amount) || 0);
    if (includeOwner) return base;
    return index === members.length - 1 ? round2(base + remainder) : base;
  });
  const customSum = round2(members.reduce((sum, member) => sum + (Number(member.amount) || 0), 0));
  const ownerShare = mode === 'custom' ? round2(total - customSum) : equalOwnerShare;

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
      if (mode === 'custom' && !(Number(member.amount) > 0)) return 'Every custom share must be greater than zero';
    }
    const emails = members.map((member) => member.email.trim().toLowerCase());
    if (new Set(emails).size !== emails.length) return 'The same member was added twice';
    if (mode === 'custom') {
      if (customSum > total) return 'Member shares add up to more than the transaction';
      if (includeOwner && ownerShare < 0.01) return 'Your own share is zero — leave yourself out instead';
      if (!includeOwner && customSum !== total) return 'Custom shares must add up to the full amount when you are not included';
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
        transaction_id: transaction.id,
        title: title.trim(),
        note: note.trim() || undefined,
        include_owner: includeOwner,
        members: members.map((member, index) => ({
          name: member.name.trim(),
          email: member.email.trim().toLowerCase(),
          ...(mode === 'custom' ? { amount: round2(Number(member.amount)) } : {}),
        })),
      };
      const result = await api('/splits', { method: 'POST', body: payload });
      notify('Split created. Members will see their share right away.', 'info', 'Split-wise');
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
          <div className="segmented" style={{ width: 190 }}>
            <button type="button" className={mode === 'equal' ? 'active' : ''} onClick={() => setMode('equal')}>
              Equal
            </button>
            <button type="button" className={mode === 'custom' ? 'active' : ''} onClick={() => setMode('custom')}>
              Custom
            </button>
          </div>
        </div>

        <div className="mini-label-row">
          <span>Name</span>
          <span>Email (invite)</span>
          <span>Amount</span>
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
            <input
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={mode === 'custom' ? member.amount : ''}
              placeholder={mode === 'custom' ? '0.00' : 'Auto'}
              disabled={mode === 'equal'}
              onChange={(event) => updateMember(member.key, 'amount', event.target.value)}
            />
            <span className="tiny muted nowrap">{inr(memberAmounts[index])}</span>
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
            <div className="mini-value">{inr(mode === 'custom' ? customSum : total - equalOwnerShare)}</div>
          </div>
        </div>

        <div className="notice" style={{ marginTop: 14 }}>
          <Icon name="info" size={14} />

          <span>
            People with this app see the split in their Split-wise tab. External contacts get a read-only page with
            the same breakdown — they pay you directly, and you confirm the settlement here.
          </span>
        </div>
      </form>
    </Modal>
  );
}
