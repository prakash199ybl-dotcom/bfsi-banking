import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import { timeAgo } from '../lib/format';
import { EmptyState, FullLoader, PageHeader, Panel, Spinner, Tabs } from '../components/ui';
import { Icon } from '../components/icons';

const LIMIT = 20;
const TYPE_ICON = { transfer: 'transfer', split: 'split', security: 'shield', fraud: 'alert', system: 'info' };

export default function Notifications() {
  const { notify } = useToast();
  const { lastEvent } = useSocket();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, has_more: false });
  const [tab, setTab] = useState('all');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const handled = useRef(0);

  async function load() {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        limit: String(LIMIT),
        offset: String(offset),
        unread_only: tab === 'unread' ? 'true' : 'false',
      });
      const data = await api(`/notifications?${query.toString()}`);
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      notify(err.message, 'danger', 'Notifications');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [tab, offset]);

  useEffect(() => {
    if (!lastEvent || lastEvent.type !== 'notification:new' || lastEvent.at === handled.current) return;
    handled.current = lastEvent.at;
    if (offset === 0) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent]);

  async function markRead(item) {
    if (item.is_read) return;
    try {
      await api(`/notifications/${item.id}/read`, { method: 'PATCH' });
      setItems((list) => list.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)));
      window.dispatchEvent(new Event('bfsi:refresh-badges'));
    } catch (err) {
      notify(err.message, 'danger');
    }
  }

  async function open(item) {
    await markRead(item);
    if (item.metadata?.split_id) navigate(`/split-wise/${item.metadata.split_id}`);
    else if (item.metadata?.transaction_id) navigate('/transactions');
  }

  async function markAll() {
    setBusy(true);
    try {
      const result = await api('/notifications/read-all', { method: 'POST' });
      setItems((list) => list.map((row) => ({ ...row, is_read: true })));
      notify(`${result.updated} notification${result.updated === 1 ? '' : 's'} marked as read.`, 'info', 'Notifications');
      window.dispatchEvent(new Event('bfsi:refresh-badges'));
      if (tab === 'unread') load();
    } catch (err) {
      notify(err.message, 'danger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        subtitle="Transfers, split updates, security events and system messages — live over Socket.IO."
        actions={
          <button type="button" className="btn ghost" onClick={markAll} disabled={busy || items.length === 0}>
            {busy ? <Spinner label="Marking" /> : (
              <>
                <Icon name="check" size={15} />
                Mark all read
              </>
            )}
          </button>
        }
      />

      <Panel title="Inbox" subtitle={`${pagination.total} notification${pagination.total === 1 ? '' : 's'}`} padded={false}>
        <div style={{ padding: '14px 22px 0' }}>
          <Tabs
            tabs={[
              { value: 'all', label: 'All' },
              { value: 'unread', label: 'Unread' },
            ]}
            value={tab}
            onChange={(value) => {
              setTab(value);
              setOffset(0);
            }}
            paper
          />
        </div>

        {loading ? (
          <div className="center-note">
            <Spinner label="Loading inbox" />
          </div>
        ) : items.length === 0 ? (
          <div className="paper-pad">
            <EmptyState
              icon="bell"
              title={tab === 'unread' ? 'Inbox zero' : 'No notifications yet'}
              body={
                tab === 'unread'
                  ? 'Every notification has been read. Nice.'
                  : 'Transfers, split updates and security alerts will appear here.'
              }
            />
          </div>
        ) : (
          <>
            <div style={{ padding: '4px 22px 12px' }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`notif-row ${item.is_read ? '' : 'unread'}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => open(item)}
                >
                  <span className="icon-bubble">
                    <Icon name={TYPE_ICON[item.type] || 'info'} size={16} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="notif-title">{item.title}</div>
                    <div className="notif-body">{item.body}</div>
                    <div className="row" style={{ gap: 10, marginTop: 5 }}>
                      <span className="tiny muted caps">{item.type}</span>
                      {(item.metadata?.split_id || item.metadata?.transaction_id) && (
                        <Link
                          to={item.metadata?.split_id ? `/split-wise/${item.metadata.split_id}` : '/transactions'}
                          className="btn link"
                          onClick={(event) => event.stopPropagation()}
                        >
                          Open
                        </Link>
                      )}
                      {!item.is_read && (
                        <button
                          type="button"
                          className="btn link"
                          onClick={(event) => {
                            event.stopPropagation();
                            markRead(item);
                          }}
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                  <span className="notif-time">{timeAgo(item.created_at)}</span>
                </div>
              ))}
            </div>

            <div className="pagination">
              <span>
                {offset + 1}–{offset + items.length} of {pagination.total}
              </span>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn sm paper-ghost"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - LIMIT))}
                >
                  <Icon name="chevronLeft" size={14} />
                  Newer
                </button>
                <button
                  type="button"
                  className="btn sm paper-ghost"
                  disabled={!pagination.has_more}
                  onClick={() => setOffset(offset + LIMIT)}
                >
                  Older
                  <Icon name="chevronRight" size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
