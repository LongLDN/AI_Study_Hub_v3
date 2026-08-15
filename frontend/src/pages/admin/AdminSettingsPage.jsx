import { useState, useEffect, useRef } from 'react';
import { adminService } from '../../services/adminService';
import AiPromptsSettingsPanel from '../../components/admin/settings/AiPromptsSettingsPanel';
import PayosSettingsPanel from '../../components/admin/settings/PayosSettingsPanel';
import EmailSettingsPanel from '../../components/admin/settings/EmailSettingsPanel';
import SupabaseSettingsPanel from '../../components/admin/settings/SupabaseSettingsPanel';
import CloudflareSettingsPanel from '../../components/admin/settings/CloudflareSettingsPanel';
import { PayOSIcon, SupabaseIcon, CloudflareIcon, EmailSmtpIcon, GeminiIcon } from '../../components/common/BrandIcons';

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
  info:         { bg: '#dbeafe', color: '#1d4ed8', label: 'Info' },
  announcement: { bg: '#ede9fe', color: '#7c3aed', label: 'Announcement' },
  warning:      { bg: '#fef3c7', color: '#b45309', label: 'Warning' },
  alert:        { bg: '#fee2e2', color: '#dc2626', label: 'Alert' },
};

/* ── Active Storage Switch Panel ── */
function StorageSettingsPanel({ onNavigateTab }) {
  const [settings, setSettings] = useState({ provider: 'supabase', supabaseConfigured: false, r2Configured: false });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadSettings = () => {
    adminService.getStorageSettings().then(setSettings)
      .catch(error => setErrorMsg(error.message || 'Could not load storage settings.'));
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const isSelectedConfigured = settings.provider === 'r2' ? settings.r2Configured : settings.supabaseConfigured;

  const save = async () => {
    if (!isSelectedConfigured) {
      setErrorMsg(`Cannot set ${settings.provider === 'r2' ? 'Cloudflare R2' : 'Supabase Storage'} as active provider because its API keys are not configured yet.`);
      return;
    }
    try {
      setSaving(true);
      setMessage('');
      setErrorMsg('');
      const saved = await adminService.saveStorageSettings({ provider: settings.provider });
      setSettings(saved);
      setMessage('Storage setting saved successfully. It will apply to all newly uploaded documents.');
    } catch (error) {
      setErrorMsg(error.message || 'Could not save storage setting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingSection
      title="Primary Document Storage Selection"
      description="Choose which verified cloud storage provider newly uploaded student materials and documents will be saved to."
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M4 6h16v12H4zM8 10h8M8 14h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      }
    >
      <div className="as-group">
        <div className="as-group-label">💾 Active Storage Provider</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', marginTop: '14px', marginBottom: '16px' }}>
          {/* Supabase Card */}
          <div
            onClick={() => setSettings(value => ({ ...value, provider: 'supabase' }))}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: settings.provider === 'supabase' ? '2px solid #10b981' : '1.5px solid #e2e8f0',
              background: settings.provider === 'supabase' ? '#f0fdf4' : '#ffffff',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              boxShadow: settings.provider === 'supabase' ? '0 4px 14px rgba(16, 185, 129, 0.12)' : 'none',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <SupabaseIcon size={24} />
                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>Supabase Storage</strong>
              </div>
              <span style={{
                fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: '10px',
                background: settings.supabaseConfigured ? '#dcfce7' : '#fee2e2',
                color: settings.supabaseConfigured ? '#15803d' : '#b91c1c',
              }}>
                {settings.supabaseConfigured ? '🟢 Keys Ready' : '🔴 Missing Keys'}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b', lineHeight: 1.4 }}>
              PostgreSQL-native storage for structured course documents, verified public signed URLs, and real-time syncing.
            </p>
            {!settings.supabaseConfigured && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onNavigateTab('supabase'); }}
                style={{
                  alignSelf: 'flex-start', background: '#fee2e2', border: '1px solid #fca5a5',
                  color: '#991b1b', borderRadius: '6px', padding: '4px 10px', fontSize: '0.78rem',
                  fontWeight: 600, cursor: 'pointer',
                }}
              >
                ⚙️ Configure Supabase Keys &rarr;
              </button>
            )}
          </div>

          {/* Cloudflare R2 Card */}
          <div
            onClick={() => setSettings(value => ({ ...value, provider: 'r2' }))}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: settings.provider === 'r2' ? '2px solid #f97316' : '1.5px solid #e2e8f0',
              background: settings.provider === 'r2' ? '#fff7ed' : '#ffffff',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              boxShadow: settings.provider === 'r2' ? '0 4px 14px rgba(249, 115, 22, 0.12)' : 'none',
              transition: 'all 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CloudflareIcon size={24} />
                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>Cloudflare R2 Storage</strong>
              </div>
              <span style={{
                fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: '10px',
                background: settings.r2Configured ? '#dcfce7' : '#fee2e2',
                color: settings.r2Configured ? '#15803d' : '#b91c1c',
              }}>
                {settings.r2Configured ? '🟢 Keys Ready' : '🔴 Missing Keys'}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b', lineHeight: 1.4 }}>
              S3-compatible global object storage with zero egress fees, lightning-fast CDN edge caching, and scalable capacity.
            </p>
            {!settings.r2Configured && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onNavigateTab('cloudflare'); }}
                style={{
                  alignSelf: 'flex-start', background: '#fee2e2', border: '1px solid #fca5a5',
                  color: '#991b1b', borderRadius: '6px', padding: '4px 10px', fontSize: '0.78rem',
                  fontWeight: 600, cursor: 'pointer',
                }}
              >
                ⚙️ Configure Cloudflare R2 Keys &rarr;
              </button>
            )}
          </div>
        </div>

        {/* Warning Alert if keys missing for selected provider */}
        {!isSelectedConfigured && (
          <div style={{
            padding: '12px 16px', borderRadius: '8px', background: '#fef2f2',
            border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.84rem', marginBottom: '12px',
          }}>
            ⚠️ <strong>Cannot activate {settings.provider === 'r2' ? 'Cloudflare R2' : 'Supabase Storage'}:</strong> API keys are not configured yet. Please configure the keys in the <strong>{settings.provider === 'r2' ? 'Cloudflare' : 'Supabase'}</strong> tab first.
          </div>
        )}

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#eef2ff', color: '#3730a3', padding: '6px 14px', borderRadius: '8px', fontSize: '0.84rem', fontWeight: 700 }}>
          <span>Current Active Storage:</span>
          <span>{settings.provider === 'r2' ? '🛡️ Cloudflare R2' : '☁️ Supabase Storage'}</span>
        </div>
      </div>

      {message && (
        <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '8px', background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#15803d', fontSize: '0.84rem', fontWeight: 600 }}>
          {message}
        </div>
      )}

      {errorMsg && (
        <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.84rem', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px', marginTop: '12px' }}>
        <button
          type="button"
          className="as-save-btn"
          onClick={save}
          disabled={saving || !isSelectedConfigured}
          style={{
            opacity: isSelectedConfigured ? 1 : 0.6,
            cursor: isSelectedConfigured ? 'pointer' : 'not-allowed',
          }}
        >
          {saving ? 'Saving...' : 'Set as Active Storage Provider'}
        </button>
      </div>
    </SettingSection>
  );
}

/* ── Notifications Panel ── */
function NotificationsPanel() {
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
    const confirmed = window.confirm(`Delete notification "${notification.title}"? Users will no longer see it.`);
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

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', alignItems: 'stretch' }}>
      {/* Compose */}
      <div ref={notifSectionRef}>
        <SettingSection
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          }
          title="Send Notification to Users"
          description="Compose and broadcast a notification to all or selected groups of users on the platform."
        >
          {notifError && <div className="as-error-message" style={{ color: '#dc2626', marginBottom: '16px', background: '#fee2e2', padding: '12px', borderRadius: '8px' }}>{notifError}</div>}
          <div className="as-group">
            <div className="as-group-label">✉️ Compose Message</div>
            <div className="as-notif-form">
              <div className="as-notif-row2">
                <div className="as-form-group" style={{ flex: 1 }}>
                  <label className="as-form-label">Recipients</label>
                  <select className="as-form-input" value={notifRecipient} onChange={e => setNotifRecipient(e.target.value)}>
                    <option value="All Users">All Users</option>
                    <option value="Basic Plan">Basic Plan Users</option>
                    <option value="PLUS Plan">PLUS Plan Users</option>
                    <option value="PRO Plan">PRO Plan Users</option>
                  </select>
                </div>
                <div className="as-form-group" style={{ flex: 1 }}>
                  <label className="as-form-label">Type</label>
                  <div className="as-type-tabs">
                    {Object.keys(TYPE_CFG).map(t => (
                      <button
                        key={t}
                        type="button"
                        className={`as-type-tab${notifType === t ? ' as-type-active' : ''}`}
                        onClick={() => setNotifType(t)}
                      >
                        {TYPE_CFG[t].label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="as-form-group as-notif-field">
                <label className="as-form-label">Title</label>
                <input
                  type="text"
                  placeholder="e.g. Scheduled maintenance notice"
                  className="as-form-input"
                  value={notifTitle}
                  onChange={e => setNotifTitle(e.target.value)}
                />
              </div>

              <div className="as-form-group as-notif-field">
                <label className="as-form-label">Message Body</label>
                <textarea
                  className="as-form-input as-textarea"
                  rows={4}
                  placeholder="Write your announcement or alert message here..."
                  value={notifBody}
                  onChange={e => setNotifBody(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="as-section-footer">
            <button
              className={`as-save-btn${sent ? ' as-save-done' : ''}`}
              onClick={handleSendNotif}
              disabled={sending || !notifTitle.trim() || !notifBody.trim()}
            >
              {sent ? '✓ Broadcasted!' : sending ? 'Sending...' : 'Broadcast Notification'}
            </button>
          </div>
        </SettingSection>
      </div>

      {/* History */}
      <div>
        <SettingSection
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
              <polyline points="12 6 12 12 16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          }
          title="Notification History"
          description="Recent broadcasts and announcements sent to platform users."
        >
          <div className="as-history-list" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {history.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>No broadcasts sent yet.</div>
            ) : history.map(item => (
              <div key={item.id} className="as-history-item" style={{ padding: '12px 14px', borderBottom: '1px solid #f3f4f6' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <strong style={{ fontSize: 13, color: '#1f2937' }}>{item.title}</strong>
                  <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: TYPE_CFG[item.type]?.bg || '#ede9fe', color: TYPE_CFG[item.type]?.color || '#7c3aed', fontWeight: 600 }}>
                    {TYPE_CFG[item.type]?.label || item.type}
                  </span>
                </div>
                <p style={{ margin: '0 0 6px', fontSize: 12.5, color: '#4b5563', lineHeight: 1.4 }}>{item.body || item.content}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#9ca3af' }}>
                  <span>{item.recipients || 'All Users'} &bull; {item.sentAt || item.createdAt}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => startEditNotification(item)}
                      style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNotification(item)}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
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
  { id: 'ai_prompts', label: 'AI Models & Prompts', icon: GeminiIcon, desc: 'OpenAI, Gemini, DeepSeek & Prompts (Grading, Summary, Quiz, Tutor)' },
  { id: 'payos', label: 'PayOS Gateway', icon: PayOSIcon, desc: 'PayOS API keys, Webhook endpoint, and connection testing' },
  { id: 'email', label: 'Email (SMTP)', icon: EmailSmtpIcon, desc: 'SMTP outbound server, authentication, and live test email' },
  { id: 'supabase', label: 'Supabase Storage', icon: SupabaseIcon, desc: 'Supabase URL, Service Role Keys, and Bucket management' },
  { id: 'cloudflare', label: 'Cloudflare R2 & Turnstile', icon: CloudflareIcon, desc: 'Cloudflare R2 Object Storage and Turnstile Smart Captcha' },
  { id: 'storage_mode', label: 'Storage Switch', icon: null, emoji: '💾', desc: 'Toggle primary upload destination (Supabase / Cloudflare R2)' },
  { id: 'notifications', label: 'Announcements', icon: null, emoji: '🔔', desc: 'Broadcast notifications to students and view history' },
];

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState('ai_prompts');

  return (
    <div className="as-page">
      <div style={{ marginBottom: 20 }}>
        <h1 className="as-page-title">Admin Settings & Configuration Hub</h1>
        <p className="as-page-sub">Centralized management for AI models, prompts, PayOS payment gateway, SMTP email, Supabase, Cloudflare, and broadcasts.</p>
      </div>

      {/* Top Tab Bar */}
      <div style={{
        display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6, marginBottom: 20,
        borderBottom: '1px solid #e5e7eb',
      }}>
        {SETTING_TABS.map(tab => {
          const isActive = activeTab === tab.id;
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '10px 16px',
                borderRadius: '8px 8px 0 0',
                border: 'none',
                borderBottom: isActive ? '3px solid #6366f1' : '3px solid transparent',
                background: isActive ? '#f5f3ff' : 'transparent',
                color: isActive ? '#4338ca' : '#4b5563',
                fontWeight: isActive ? 700 : 500,
                fontSize: 13.5,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              {IconComp ? <IconComp size={18} /> : <span>{tab.emoji}</span>}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Contents */}
      {activeTab === 'ai_prompts' && <AiPromptsSettingsPanel />}
      {activeTab === 'payos' && <PayosSettingsPanel />}
      {activeTab === 'email' && <EmailSettingsPanel />}
      {activeTab === 'supabase' && <SupabaseSettingsPanel />}
      {activeTab === 'cloudflare' && <CloudflareSettingsPanel />}
      {activeTab === 'storage_mode' && <StorageSettingsPanel onNavigateTab={setActiveTab} />}
      {activeTab === 'notifications' && <NotificationsPanel />}
    </div>
  );
}
