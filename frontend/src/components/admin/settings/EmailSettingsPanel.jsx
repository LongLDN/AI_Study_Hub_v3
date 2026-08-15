import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { EmailSmtpIcon } from '../../common/BrandIcons';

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
        <div className="as-section-icon" style={{ background: '#fef2f2', borderRadius: 10, padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <EmailSmtpIcon size={26} />
        </div>
        <div>
          <h2 className="as-section-title">Email (SMTP) & Notification Service</h2>
          <p className="as-section-desc">Configure the outbound SMTP mail server used for sending verification codes, password reset links, and system notices.</p>
        </div>
      </div>

      <div className="as-section-body">
        {msg.text && (
          <div style={{
            padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13,
            background: msg.type === 'success' ? '#ecfdf5' : '#fef2f2',
            color: msg.type === 'success' ? '#047857' : '#b91c1c',
            border: `1px solid ${msg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
          }}>
            {msg.text}
          </div>
        )}

        {/* Server & Port */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label">SMTP Host *</label>
            <input
              type="text"
              placeholder="e.g. smtp.gmail.com, smtp.sendgrid.net"
              className="as-form-input"
              value={form['email.smtp_host']}
              onChange={e => setForm(f => ({ ...f, 'email.smtp_host': e.target.value }))}
            />
            <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>Default for Gmail: <code>smtp.gmail.com</code></div>
          </div>

          <div className="as-form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className="as-form-label" style={{ margin: 0 }}>SMTP Port *</label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, 'email.smtp_port': '587', 'email.smtp_starttls': 'true' }))}
                  style={{
                    padding: '2px 6px', borderRadius: 4, border: '1px solid #c7d2fe', background: form['email.smtp_port'] === '587' ? '#e0e7ff' : '#f8fafc',
                    color: '#4338ca', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                  }}
                  title="Google Gmail & SendGrid recommended STARTTLS port"
                >
                  587 (TLS)
                </button>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, 'email.smtp_port': '465', 'email.smtp_starttls': 'false' }))}
                  style={{
                    padding: '2px 6px', borderRadius: 4, border: '1px solid #c7d2fe', background: form['email.smtp_port'] === '465' ? '#e0e7ff' : '#f8fafc',
                    color: '#4338ca', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                  }}
                  title="Direct SSL encryption port"
                >
                  465 (SSL)
                </button>
              </div>
            </div>
            <input
              type="number"
              placeholder="587"
              className="as-form-input"
              value={form['email.smtp_port']}
              onChange={e => setForm(f => ({ ...f, 'email.smtp_port': e.target.value }))}
            />
            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>
              💡 <em>Cổng SMTP do nhà cung cấp (Gmail/SendGrid) quy định: <strong>587</strong> (STARTTLS) hoặc <strong>465</strong> (SSL).</em>
            </div>
          </div>
        </div>

        {/* Username & Password */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label">SMTP Username / Email *</label>
            <input
              type="text"
              placeholder="e.g. your-email@gmail.com"
              className="as-form-input"
              value={form['email.smtp_username']}
              onChange={e => setForm(f => ({ ...f, 'email.smtp_username': e.target.value }))}
            />
          </div>

          <div className="as-form-group">
            <label className="as-form-label">SMTP App Password *</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPass ? 'text' : 'password'}
                placeholder="Enter App Password (16 characters for Gmail)..."
                className="as-form-input"
                value={form['email.smtp_password']}
                onChange={e => setForm(f => ({ ...f, 'email.smtp_password': e.target.value }))}
                style={{ paddingRight: 60 }}
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: '#6b7280', cursor: 'pointer' }}
              >
                {showPass ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
        </div>

        {/* Sender Info */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 20 }}>
          <div className="as-form-group">
            <label className="as-form-label">Sender Display Name</label>
            <input
              type="text"
              placeholder="e.g. AI Study Hub"
              className="as-form-input"
              value={form['email.from_name']}
              onChange={e => setForm(f => ({ ...f, 'email.from_name': e.target.value }))}
            />
          </div>

          <div className="as-form-group">
            <label className="as-form-label">From Email Address</label>
            <input
              type="email"
              placeholder="e.g. support@aistudyhub.com"
              className="as-form-input"
              value={form['email.from_email']}
              onChange={e => setForm(f => ({ ...f, 'email.from_email': e.target.value }))}
            />
          </div>
        </div>

        {/* Live Test Email Card */}
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 16 }}>
          <div style={{ fontWeight: 600, fontSize: 13, color: '#1e293b', marginBottom: 6 }}>
            ✉️ Live SMTP Test
          </div>
          <p style={{ margin: '0 0 10px', fontSize: 12, color: '#64748b' }}>
            Send a real test email to verify your SMTP host, authentication, and port settings:
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="email"
              placeholder="Enter your email to receive test message..."
              value={testEmail}
              onChange={e => setTestEmail(e.target.value)}
              className="as-form-input"
              style={{ background: '#fff' }}
            />
            <button
              type="button"
              onClick={handleSendTestEmail}
              disabled={testing}
              style={{
                padding: '9px 18px', borderRadius: 8, background: '#059669', color: '#fff',
                border: 'none', fontWeight: 600, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >
              {testing ? 'Sending...' : 'Send Test Email'}
            </button>
          </div>
        </div>
      </div>

      <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button
          type="button"
          className="as-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Email Configuration'}
        </button>
      </div>
    </div>
  );
}
