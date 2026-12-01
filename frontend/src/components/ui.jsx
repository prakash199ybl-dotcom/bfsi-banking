import { useEffect, useState } from 'react';
import { Icon } from './icons';

export function Spinner({ label }) {
  return (
    <span className="row" style={{ gap: 8 }}>
      <span className="spin" />
      {label && <span className="muted small">{label}</span>}
    </span>
  );
}

export function FullLoader({ label = 'Opening the ledger…' }) {
  return (
    <div className="full-loader">
      <div className="row" style={{ gap: 10 }}>
        <span className="spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="head-actions">{actions}</div>}
    </header>
  );
}

export function Badge({ tone = 'muted', children, dot = false }) {
  return (
    <span className={`badge ${tone}`}>
      {dot && <span className="badge-dot" />}
      {children}
    </span>
  );
}

const STATUS_MAP = {
  split: {
    open: ['brass', 'Open'],
    settled: ['green', 'Settled'],
    cancelled: ['muted', 'Cancelled'],
  },
  share: {
    pending: ['muted', 'Pending'],
    marked_paid: ['amber', 'Marked paid'],
    settled: ['green', 'Settled'],
  },
  tx: {
    success: ['green', 'Success'],
    pending: ['amber', 'Pending'],
    failed: ['red', 'Failed'],
  },
  kyc: {
    verified: ['green', 'Verified'],
    pending: ['amber', 'Pending'],
    rejected: ['red', 'Rejected'],
    approved: ['green', 'Approved'],
  },
  aml: {
    open: ['amber', 'Open'],
    reviewed: ['brass', 'Reviewed'],
    dismissed: ['muted', 'Dismissed'],
  },
  schedule: {
    active: ['green', 'Active'],
    paused: ['amber', 'Paused'],
    cancelled: ['muted', 'Cancelled'],
    completed: ['brass', 'Completed'],
  },
  severity: {
    high: ['red', 'High'],
    medium: ['amber', 'Medium'],
    low: ['muted', 'Low'],
  },
};

export function StatusBadge({ kind, status }) {
  const entry = (STATUS_MAP[kind] || {})[status];
  if (!entry) return <Badge>{status || '—'}</Badge>;
  return <Badge tone={entry[0]}>{entry[1]}</Badge>;
}

export function Field({ label, hint, htmlFor, children, required = false, className = '' }) {
  return (
    <label className={`field ${className}`} htmlFor={htmlFor}>
      {label && (
        <span className="label">
          {label}
          {required && <span style={{ color: '#a33b28' }}> *</span>}
        </span>
      )}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function EmptyState({ icon = 'info', title, body, action }) {
  return (
    <div className="empty">
      <div className="empty-ico">
        <Icon name={icon} size={22} />
      </div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn paper" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, subtitle, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <div>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn paper" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </div>
  );
}

export function ProgressBar({ value, max, thin = false, dark = false, tone }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (Number(value) / Number(max)) * 100)) : 0;
  return (
    <div className={`progress ${thin ? 'thin' : ''} ${dark ? 'dark' : ''}`}>
      <span style={{ width: `${pct}%`, ...(tone ? { background: tone } : {}) }} />
    </div>
  );
}

export function Tabs({ tabs, value, onChange, paper = false }) {
  return (
    <div className={`tabs ${paper ? 'paper' : ''}`} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          className={`tab ${value === tab.value ? 'active' : ''}`}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function StatCard({ label, value, hint, tone = 'paper', icon }) {
  return (
    <div className={`stat ${tone === 'teal' ? 'teal' : ''}`}>
      <div className="stat-label">
        {icon && <Icon name={icon} size={13} />}
        {label}
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, action, children, padded = true, className = '' }) {
  return (
    <section className={`paper ${className}`}>
      {(title || action) && (
        <div className="paper-head">
          <div>
            {title && <div className="paper-title">{title}</div>}
            {subtitle && <div className="paper-sub">{subtitle}</div>}
          </div>
          {action}
        </div>
      )}
      <div className={padded ? 'paper-pad' : ''}>{children}</div>
    </section>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return <div className="form-error">{children}</div>;
}

export function CopyButton({ value, label = 'Copy link', className = 'btn sm paper-ghost' }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const field = document.createElement('textarea');
      field.value = value;
      document.body.appendChild(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button type="button" className={className} onClick={copy}>
      <Icon name={copied ? 'check' : 'copy'} size={13} />
      {copied ? 'Copied' : label}
    </button>
  );
}

export function RiskSummary({ risk }) {
  if (!risk) return null;
  const tone = risk.score >= 61 ? 'red' : risk.score >= 31 ? 'amber' : 'green';
  return (
    <div className="risk-panel">
      <div className="row between">
        <span className="caps">Adaptive risk check</span>
        <Badge tone={tone}>{risk.score} / 100</Badge>
      </div>
      {Array.isArray(risk.reasons) && risk.reasons.length > 0 ? (
        <div className="risk-chips">
          {risk.reasons.map((reason, index) => {
            const isObject = reason && typeof reason === 'object';
            const label = isObject ? reason.label : String(reason);
            return (
              <span key={isObject ? reason.code || label : `${label}-${index}`} className="risk-chip">
                {label}
                {isObject && reason.points !== undefined ? ` · +${reason.points}` : ''}
              </span>
            );
          })}
        </div>
      ) : (
        <div className="risk-chips">
          <span className="risk-chip">No risk signals</span>
        </div>
      )}
    </div>
  );
}
