import { Link } from 'react-router-dom';
import { Icon } from './icons';

const FEATURES = [
  {
    icon: 'shield',
    title: 'Risk-based sign-in',
    body: 'Device, IP and hour signals decide whether a password is enough or an email code is required.',
  },
  {
    icon: 'split',
    title: 'Split any payment',
    body: 'Turn a dinner debit into shared shares, invite app users or send a read-only link to anyone.',
  },
  {
    icon: 'bell',
    title: 'Live fraud alerts',
    body: 'Transfers are scored in real time and risky ones reach your screen instantly over websockets.',
  },
];

export default function AuthAside({ title, copy, demo }) {
  return (
    <aside className="auth-left">
      <div>
        <Link to="/login" className="auth-brand">
          <span className="brand-mark">₹</span>
          BFSI Ledger
        </Link>
        <h1 className="auth-title">{title}</h1>
        <p className="auth-copy">{copy}</p>

        <div className="auth-features">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="auth-feature">
              <span className="feature-ico">
                <Icon name={feature.icon} size={16} />
              </span>
              <span>
                <b>{feature.title}</b>
                {feature.body}
              </span>
            </div>
          ))}
        </div>

        {demo}
      </div>

      <div className="tiny" style={{ color: 'rgba(157, 179, 170, 0.6)', letterSpacing: '0.08em' }}>
        A portfolio build · simulated money · no real payments, credit or KYC
      </div>
    </aside>
  );
}
