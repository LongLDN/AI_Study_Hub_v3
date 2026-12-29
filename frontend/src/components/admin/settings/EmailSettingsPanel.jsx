import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { Eye, EyeOff, Mail, Save, Send } from 'lucide-react';

export default function EmailSettingsPanel() {
  const [form, setForm] = useState({
    'email.smtp_host': 'smtp.gmail.com',
    'email.smtp_port': '587',
    'email.smtp_username': '',
    'email.smtp_password': '',
    'email.from_name': 'AI Study Hub',
    'email.from_email': '',
    'email.smtp_auth': 'true',
    'email.smtp_starttls': 'true',
  });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await adminService.getCategorySettings('EMAIL');
      setForm({
        'email.smtp_host': data?.['email.smtp_host']?.value || 'smtp.gmail.com',
        'email.smtp_port': data?.['email.smtp_port']?.value || '587',
        'email.smtp_username': data?.['email.smtp_username']?.value || '',
        'email.smtp_password': data?.['email.smtp_password']?.value || '',
        'email.from_name': data?.['email.from_name']?.value || 'AI Study Hub',
        'email.from_email': data?.['email.from_email']?.value || '',
        'email.smtp_auth': data?.['email.smtp_auth']?.value || 'true',
        'email.smtp_starttls': data?.['email.smtp_starttls']?.value || 'true',
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Could not load email settings.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSendTestEmail = async () => {
    if (!testEmail || !testEmail.includes('@')) {
      setMsg({ type: 'error', text: 'Please enter a valid recipient email address for testing.' });
      return;
    }
    try {
      setTesting(true);
      setMsg({ type: '', text: '' });
      const res = await adminService.testEmailSettings({
        ...form,
        toEmail: testEmail,
      });
      if (res.success) {
        setMsg({ type: 'success', text: `✅ ${res.message}` });
      } else {
        setMsg({ type: 'error', text: `❌ ${res.message}` });
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to send test email.' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMsg({ type: '', text: '' });
      await adminService.updateCategorySettings('EMAIL', form);
      setMsg({ type: 'success', text: '✅ Email SMTP settings saved successfully.' });
      await loadSettings();
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to save email settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="as-section">
      <div className="as-section-header">
        <div className="as-section-icon"><Mail size={21} aria-hidden="true" /></div>
        <div>
          <h2 className="as-section-title">Email (SMTP) & Notification Service</h2>
          <p className="as-section-desc">Configure the outbound SMTP mail server used for sending verification codes, password reset links, and system notices.</p>
        </div>
      </div>

      <div className="as-section-body">
        {msg.text && (
          <div className={msg.type === "error" ? "error-message" : undefined}
            role="status"
            style={{
              padding: '10px 14px', borderRadius: 10, marginBottom: 16, fontSize: 13,
              background: msg.type === 'success' ? 'var(--dark-success-bg, #ecfdf5)' : 'var(--dark-danger-bg, #fef2f2)',
              color: msg.type === 'success' ? 'var(--dark-success, #047857)' : 'var(--dark-danger, #b91c1c)',
              border: `1px solid ${msg.type === 'success' ? 'var(--dark-success, #059669)' : 'var(--dark-danger, #dc2626)'}`,
            }}
          >
            {msg.text}
          </div>
        )}

        {/* Server & Port */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label" htmlFor="smtp-host" style={{ minHeight: 32, display: 'flex', alignItems: 'center' }}>SMTP Host *</label>
            <input
              id="smtp-host"
              type="text"
              placeholder="e.g. smtp.gmail.com, smtp.sendgrid.net"
              className="as-form-input"
              value={form['email.smtp_host']}
              onChange={e => setForm(f => ({ ...f, 'email.smtp_host': e.target.value }))}
            />
            <div style={{ fontSize: 11, color: 'var(--dark-muted, #9ca3af)', marginTop: 4 }}>Default for Gmail: <code>smtp.gmail.com</code></div>
          </div>

          <div className="as-form-group">
            <div className="as-email-port-head">
              <label className="as-form-label" htmlFor="smtp-port" style={{ margin: 0 }}>SMTP Port *</label>
              <div className="as-email-port-presets" role="group" aria-label="SMTP port presets">
                <button
                  type="button"
                  aria-pressed={form['email.smtp_port'] === '587'}
                  className={`as-email-preset-btn${form['email.smtp_port'] === '587' ? ' is-active' : ''}`}
                  onClick={() => setForm(f => ({ ...f, 'email.smtp_port': '587', 'email.smtp_starttls': 'true' }))}
                  title="Google Gmail & SendGrid recommended STARTTLS port"
                >
                  587 (TLS)
                </button>
                <button
                  type="button"
                  aria-pressed={form['email.smtp_port'] === '465'}
                  className={`as-email-preset-btn${form['email.smtp_port'] === '465' ? ' is-active' : ''}`}
                  onClick={() => setForm(f => ({ ...f, 'email.smtp_port': '465', 'email.smtp_starttls': 'false' }))}
                  title="Direct SSL encryption port"
                >
                  465 (SSL)
                </button>
              </div>
            </div>
            <input
              id="smtp-port"
              type="number"
              placeholder="587"
              className="as-form-input"
              value={form['email.smtp_port']}
              onChange={e => setForm(f => ({ ...f, 'email.smtp_port': e.target.value }))}
            />
            <div style={{ fontSize: 11, color: 'var(--dark-muted, #6b7280)', marginTop: 4 }}>
              💡 <em>Cổng SMTP do nhà cung cấp (Gmail/SendGrid) quy định: <strong>587</strong> (STARTTLS) hoặc <strong>465</strong> (SSL).</em>
            </div>
          </div>
        </div>

        {/* Username & Password */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label" htmlFor="smtp-username">SMTP Username / Email *</label>
            <input
              id="smtp-username"
              type="text"
              placeholder="e.g. your-email@gmail.com"
              className="as-form-input"
              value={form['email.smtp_username']}
              onChange={e => setForm(f => ({ ...f, 'email.smtp_username': e.target.value }))}
            />
          </div>

          <div className="as-form-group">
            <label className="as-form-label" htmlFor="smtp-password">SMTP App Password *</label>
            <div style={{ position: 'relative' }}>
              <input
                id="smtp-password"
                type={showPass ? 'text' : 'password'}
                placeholder="Enter App Password (16 characters for Gmail)..."
                className="as-form-input"
                value={form['email.smtp_password']}
                onChange={e => setForm(f => ({ ...f, 'email.smtp_password': e.target.value }))}
                style={{ paddingRight: 92 }}
              />
              <button
                type="button"
                className="as-email-toggle-pass"
                aria-label={showPass ? 'Hide password' : 'Show password'}
                title={showPass ? 'Hide password' : 'Show password'}
                onClick={() => setShowPass(!showPass)}
              >
                {showPass ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                <span>{showPass ? 'Hide' : 'Show'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sender Info */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label" htmlFor="smtp-from-name">Sender Display Name</label>
            <input
              id="smtp-from-name"
              type="text"
              placeholder="e.g. AI Study Hub"
              className="as-form-input"
              value={form['email.from_name']}
              onChange={e => setForm(f => ({ ...f, 'email.from_name': e.target.value }))}
            />
          </div>

          <div className="as-form-group">
            <label className="as-form-label" htmlFor="smtp-from-email">From Email Address</label>
            <input
              id="smtp-from-email"
              type="email"
              placeholder="e.g. support@aistudyhub.com"
              className="as-form-input"
              value={form['email.from_email']}
              onChange={e => setForm(f => ({ ...f, 'email.from_email': e.target.value }))}
            />
          </div>
        </div>

        {/* Live Test Email Card */}
        <div style={{ background: 'var(--dark-inset, #f8fafc)', border: '1px solid var(--dark-border, #e2e8f0)', borderRadius: 12, padding: 16, marginBottom: 4 }}>
          <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--dark-title, #1e293b)', marginBottom: 6 }}>
            ✉️ Live SMTP Test
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--dark-muted, #64748b)' }}>
            Send a real test email to verify your SMTP host, authentication, and port settings:
          </p>
          <div className="as-email-test-row">
            <input
              type="email"
              placeholder="Enter your email to receive test message..."
              value={testEmail}
              onChange={e => setTestEmail(e.target.value)}
              className="as-form-input"
              style={{ background: 'var(--color-surface)', flex: '1 1 220px' }}
            />
            <button
              type="button"
              className="as-email-test-btn"
              onClick={handleSendTestEmail}
              disabled={testing}
            >
              <Send size={15} aria-hidden="true" />
              <span>{testing ? 'Sending...' : 'Send Test Email'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, paddingTop: 16, borderTop: '1px solid var(--admin-line)' }}>
        <button
          type="button"
          className="as-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          <Save size={15} aria-hidden="true" />
          <span>{saving ? 'Saving...' : 'Save Email Configuration'}</span>
        </button>
      </div>
    </div>
  );
}
