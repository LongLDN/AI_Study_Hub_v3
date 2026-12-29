import { useConfirm } from '../../components/common/ConfirmModal';
import { useState, useEffect, useRef } from 'react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import { adminService } from '../../services/adminService';
import EmailSettingsPanel from '../../components/admin/settings/EmailSettingsPanel';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  History,
  Info,
  Mail,
  Megaphone,
  Pencil,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';

/* ── Section wrapper ── */
export function SettingSection({ icon, title, description, children }) {
  return (
    <div className="as-section">
      <div className="as-section-header">
        <div className="as-section-icon">{icon}</div>
        <div>
          <h2 className="as-section-title">{title}</h2>
          <p className="as-section-desc">{description}</p>
        </div>
      </div>
      <div className="as-section-body">{children}</div>
    </div>
  );
}

/* ── Divider ── */
export const Divider = () => <div className="as-divider" />;

const TYPE_CFG = {
  info: {
    bg: 'var(--dark-info-bg, #dbeafe)',
    color: 'var(--dark-info, #1d4ed8)',
    border: 'var(--dark-info, #2563eb)',
    label: 'Info',
    icon: Info,
  },
  announcement: {
    bg: 'var(--dark-selected, #ede9fe)',
    color: 'var(--dark-accent, #6d28d9)',
    border: 'var(--dark-accent, #7c3aed)',
    label: 'Announcement',
    icon: Megaphone,
  },
  warning: {
    bg: 'var(--dark-warning-bg, #fef3c7)',
    color: 'var(--dark-warning, #b45309)',
    border: 'var(--dark-warning, #d97706)',
    label: 'Warning',
    icon: AlertTriangle,
  },
  alert: {
    bg: 'var(--dark-danger-bg, #fee2e2)',
    color: 'var(--dark-danger, #dc2626)',
    border: 'var(--dark-danger, #dc2626)',
    label: 'Alert',
    icon: AlertCircle,
  },
};

function TypeSelector({ value, onChange, ariaLabel = 'Notification type', compact = false }) {
  return (
    <div className={`as-notif-type-grid${compact ? ' is-compact' : ''}`} role="group" aria-label={ariaLabel}>
      {Object.entries(TYPE_CFG).map(([key, cfg]) => {
        const Icon = cfg.icon;
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            className={`as-notif-type-btn${active ? ' is-active' : ''}`}
            style={{
              '--type-bg': cfg.bg,
              '--type-color': cfg.color,
              '--type-border': cfg.border,
            }}
            onClick={() => onChange(key)}
          >
            <Icon size={compact ? 14 : 15} aria-hidden="true" />
            <span>{cfg.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Notifications Panel ── */
function NotificationsPanel() {
  const ask = useConfirm();
  const notifSectionRef = useRef(null);
  const [notifRecipient, setNotifRecipient] = useState('All Users');
  const [notifType,      setNotifType]      = useState('announcement');
  const [notifTitle,     setNotifTitle]     = useState('');
  const [notifBody,      setNotifBody]      = useState('');
  const [sending,        setSending]        = useState(false);
  const [sent,           setSent]           = useState(false);
  const [history,        setHistory]        = useState([]);
  const [notifError,     setNotifError]     = useState('');
  const [editingNotificationId, setEditingNotificationId] = useState(null);
  const [editNotificationForm, setEditNotificationForm] = useState({ title: '', body: '', type: 'announcement' });
  const [notificationActionId, setNotificationActionId] = useState(null);

  const loadNotificationHistory = async () => {
    try {
      const data = await adminService.getNotifications();
      setHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      setNotifError(error.message || 'Could not load notification history.');
    }
  };

  useEffect(() => {
    loadNotificationHistory();
  }, []);

  const handleSendNotif = async () => {
    if (!notifTitle.trim() || !notifBody.trim()) return;
    setSending(true);
    setNotifError('');
    try {
      await adminService.sendNotification({
        title: notifTitle.trim(),
        content: notifBody.trim(),
        recipients: notifRecipient,
        type: notifType,
      });
      setSent(true);
      setNotifTitle('');
      setNotifBody('');
      await loadNotificationHistory();
      setTimeout(() => setSent(false), 2500);
    } catch (error) {
      setNotifError(error.message || 'Could not send notification.');
    } finally {
      setSending(false);
    }
  };

  const startEditNotification = (notification) => {
    setNotifError('');
    setEditingNotificationId(notification.id);
    setEditNotificationForm({
      title: notification.title || '',
      body: notification.body || '',
      type: notification.type || 'announcement',
    });
  };

  const cancelEditNotification = () => {
    setEditingNotificationId(null);
    setEditNotificationForm({ title: '', body: '', type: 'announcement' });
  };

  const handleUpdateNotification = async (notificationId) => {
    if (!editNotificationForm.title.trim() || !editNotificationForm.body.trim()) return;
    setNotificationActionId(notificationId);
    setNotifError('');
    try {
      await adminService.updateNotification(notificationId, {
        title: editNotificationForm.title.trim(),
        content: editNotificationForm.body.trim(),
        type: editNotificationForm.type,
      });
      cancelEditNotification();
      await loadNotificationHistory();
    } catch (error) {
      setNotifError(error.message || 'Could not update notification.');
    } finally {
      setNotificationActionId(null);
    }
  };

  const handleDeleteNotification = async (notification) => {
    const confirmed = await ask({
      title: 'Delete notification?', confirmLabel: 'Delete', danger: true,
      message: `Delete notification "${notification.title}"? Users will no longer see it.`,
    });
    if (!confirmed) return;
    setNotificationActionId(notification.id);
    setNotifError('');
    try {
      await adminService.deleteNotification(notification.id);
      if (editingNotificationId === notification.id) cancelEditNotification();
      await loadNotificationHistory();
    } catch (error) {
      setNotifError(error.message || 'Could not delete notification.');
    } finally {
      setNotificationActionId(null);
    }
  };

  const canSend = Boolean(notifTitle.trim() && notifBody.trim());
  const selectedTypeCfg = TYPE_CFG[notifType] || TYPE_CFG.announcement;

  return (
    <div className="admin-announcements">
      {/* Compose */}
      <div ref={notifSectionRef}>
        <SettingSection
          icon={<Megaphone size={21} />}
          title="Send Notification to Users"
          description="Compose and broadcast a notification to all or selected groups of users on the platform."
        >
          {notifError && (
            <div className="error-message as-notif-alert" role="alert">
              {notifError}
            </div>
          )}
          <div className="as-group">
            <div className="as-group-label">Compose Message</div>
            <div className="as-notif-form">
              <div className="as-form-group as-notif-field as-notif-field-top">
                <label className="as-form-label" htmlFor="notif-recipients">Recipients</label>
                <select
                  id="notif-recipients"
                  className="as-form-input"
                  value={notifRecipient}
                  onChange={e => setNotifRecipient(e.target.value)}
                >
                  <option value="All Users">All Users</option>
                  <option value="Basic Plan">Basic Plan Users</option>
                  <option value="PLUS Plan">PLUS Plan Users</option>
                  <option value="PRO Plan">PRO Plan Users</option>
                </select>
              </div>

              <div className="as-form-group as-notif-field">
                <label className="as-form-label">Type</label>
                <TypeSelector value={notifType} onChange={setNotifType} ariaLabel="Notification type" />
              </div>

              <div className="as-form-group as-notif-field">
                <label className="as-form-label" htmlFor="notif-title">Title</label>
                <input
                  id="notif-title"
                  type="text"
                  placeholder="e.g. Scheduled maintenance notice"
                  className="as-form-input"
                  value={notifTitle}
                  onChange={e => setNotifTitle(e.target.value)}
                />
              </div>

              <div className="as-form-group as-notif-field">
                <label className="as-form-label" htmlFor="notif-body">Message Body</label>
                <textarea
                  id="notif-body"
                  className="as-form-input as-textarea"
                  rows={3}
                  placeholder="Write your announcement or alert message here..."
                  value={notifBody}
                  onChange={e => setNotifBody(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="as-section-footer as-notif-footer">
            <span className="as-notif-hint">
              Sending as <strong>{selectedTypeCfg.label}</strong> to <strong>{notifRecipient}</strong>
            </span>
            <button
              type="button"
              className={`as-save-btn${sent ? ' as-save-done' : ''}`}
              onClick={handleSendNotif}
              disabled={sending || !canSend}
            >
              {sent ? (
                <>
                  <Check size={16} aria-hidden="true" />
                  <span>Broadcasted!</span>
                </>
              ) : (
                <>
                  <Send size={15} aria-hidden="true" />
                  <span>{sending ? 'Sending...' : 'Broadcast Notification'}</span>
                </>
              )}
            </button>
          </div>
        </SettingSection>
      </div>

      {/* History */}
      <div>
        <SettingSection
          icon={<History size={21} />}
          title="Notification History"
          description="Recent broadcasts and announcements sent to platform users."
        >
          <div className="as-notif-history-list">
            {history.length === 0 ? (
              <div className="as-notif-empty">No broadcasts sent yet.</div>
            ) : history.map(item => {
              const cfg = TYPE_CFG[item.type] || TYPE_CFG.announcement;
              const TypeIcon = cfg.icon;
              const isEditing = editingNotificationId === item.id;
              const actionInProgress = notificationActionId === item.id;
              const canSaveEdit = Boolean(editNotificationForm.title.trim() && editNotificationForm.body.trim());

              return (
                <article
                  key={item.id}
                  className={`as-notif-history-card${isEditing ? ' is-editing' : ''}`}
                >
                  {isEditing ? (
                    <div className="as-notif-edit-form">
                      <div className="as-form-group">
                        <label className="as-form-label">Type</label>
                        <TypeSelector
                          value={editNotificationForm.type}
                          onChange={type => setEditNotificationForm(prev => ({ ...prev, type }))}
                          ariaLabel="Edit notification type"
                          compact
                        />
                      </div>
                      <div className="as-form-group">
                        <label className="as-form-label" htmlFor={`edit-notif-title-${item.id}`}>Title</label>
                        <input
                          id={`edit-notif-title-${item.id}`}
                          type="text"
                          className="as-form-input"
                          value={editNotificationForm.title}
                          onChange={e => setEditNotificationForm(prev => ({ ...prev, title: e.target.value }))}
                        />
                      </div>
                      <div className="as-form-group">
                        <label className="as-form-label" htmlFor={`edit-notif-body-${item.id}`}>Message Body</label>
                        <textarea
                          id={`edit-notif-body-${item.id}`}
                          className="as-form-input as-textarea"
                          rows={3}
                          value={editNotificationForm.body}
                          onChange={e => setEditNotificationForm(prev => ({ ...prev, body: e.target.value }))}
                        />
                      </div>
                      <div className="as-notif-edit-actions">
                        <button
                          type="button"
                          className="as-notif-action-btn as-notif-action-neutral"
                          onClick={cancelEditNotification}
                          disabled={actionInProgress}
                        >
                          <X size={14} aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          className="as-notif-action-btn as-notif-action-save"
                          onClick={() => handleUpdateNotification(item.id)}
                          disabled={actionInProgress || !canSaveEdit}
                        >
                          <Save size={14} aria-hidden="true" />
                          <span>{actionInProgress ? 'Saving...' : 'Save Changes'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="as-notif-history-top">
                        <strong className="as-notif-history-title">{item.title}</strong>
                        <span
                          className="as-notif-type-badge"
                          style={{
                            '--type-bg': cfg.bg,
                            '--type-color': cfg.color,
                            '--type-border': cfg.border,
                          }}
                        >
                          <TypeIcon size={12} aria-hidden="true" />
                          <span>{cfg.label}</span>
                        </span>
                      </div>
                      <p className="as-notif-history-body">{item.body || item.content}</p>
                      <div className="as-notif-history-footer">
                        <span className="as-notif-history-meta">
                          {item.recipients || 'All Users'} &bull; {item.sentAt || item.createdAt}
                        </span>
                        <div className="as-notif-item-actions">
                          <button
                            type="button"
                            className="as-notif-action-btn as-notif-action-edit"
                            onClick={() => startEditNotification(item)}
                            disabled={actionInProgress}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            className="as-notif-action-btn as-notif-action-delete"
                            onClick={() => handleDeleteNotification(item)}
                            disabled={actionInProgress}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </SettingSection>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   MAIN PAGE WITH TABS
══════════════════════════════════════════ */
const SETTING_TABS = [
  { id: 'email', label: 'Email (SMTP)', icon: Mail },
  { id: 'notifications', label: 'Announcements', icon: Megaphone },
];

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState('email');
  const ActiveIcon = SETTING_TABS.find(tab => tab.id === activeTab).icon;

  return (
    <div className="admin-page admin-settings-page">
      <AdminPageHeader title="Admin Settings" description="Configure email and announcements." />

      <div className="admin-settings-stack">
        <div className="admin-settings-mobile">
          <ActiveIcon size={18} aria-hidden="true" />
          <select className="as-form-input admin-settings-picker" aria-label="Settings category"
            value={activeTab} onChange={event => setActiveTab(event.target.value)}>
            {SETTING_TABS.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
          </select>
        </div>
        <div className="admin-settings-tabs" role="group" aria-label="Settings category">
          {SETTING_TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setActiveTab(id)}
              aria-pressed={activeTab === id} aria-controls="admin-settings-panel">
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div
          className="admin-settings-surface"
          id="admin-settings-panel"
        >
          {activeTab === 'email' && <EmailSettingsPanel />}
          {activeTab === 'notifications' && <NotificationsPanel />}
        </div>
      </div>
    </div>
  );
}
