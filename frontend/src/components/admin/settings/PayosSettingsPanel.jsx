import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { CreditCard } from 'lucide-react';

export default function PayosSettingsPanel() {
  const [form, setForm] = useState({
    'payos.client_id': '',
    'payos.api_key': '',
    'payos.checksum_key': '',
    'payos.environment': 'sandbox',
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [showChecksum, setShowChecksum] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [connectionStatus, setConnectionStatus] = useState(null);

  const webhookUrl = `${window.location.origin.replace(':5173', ':8080')}/api/payments/payos/webhook`;

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await adminService.getCategorySettings('PAYOS');
      setForm({
        'payos.client_id': data?.['payos.client_id']?.value || '',
        'payos.api_key': data?.['payos.api_key']?.value || '',
        'payos.checksum_key': data?.['payos.checksum_key']?.value || '',
        'payos.environment': data?.['payos.environment']?.value || 'sandbox',
      });
      if (data?.['payos.client_id']?.configured && data?.['payos.api_key']?.configured) {
        setConnectionStatus('configured');
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Could not load PayOS settings.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleTest = async () => {
    try {
      setTesting(true);
      setMsg({ type: '', text: '' });
      const res = await adminService.testPayosSettings(form);
      if (res.success) {
        setConnectionStatus('active');
        setMsg({ type: 'success', text: `✅ ${res.message}` });
      } else {
        setConnectionStatus('error');
        setMsg({ type: 'error', text: `❌ ${res.message}` });
      }
    } catch (err) {
      setConnectionStatus('error');
      setMsg({ type: 'error', text: err.message || 'Test failed.' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMsg({ type: '', text: '' });
      await adminService.updateCategorySettings('PAYOS', form);
      setMsg({ type: 'success', text: '✅ PayOS configuration saved successfully.' });
      await loadSettings();
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to save PayOS settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="as-section">
      <div className="as-section-header">
        <div className="as-section-icon"><CreditCard size={21} aria-hidden="true" /></div>
        <div>
          <h2 className="as-section-title">PayOS Payment Gateway Configuration</h2>
          <p className="as-section-desc">Manage API credentials, webhook endpoints, and transaction security keys for PayOS VietQR payment processing.</p>
        </div>
      </div>

      <div className="as-section-body">
        {msg.text && (
          <div className={msg.type === "error" ? "error-message" : undefined} style={{
            padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13,
            background: msg.type === 'success' ? 'var(--dark-success-bg, #ecfdf5)' : 'var(--dark-danger-bg, #fef2f2)',
            color: msg.type === 'success' ? 'var(--dark-success, #047857)' : 'var(--dark-danger, #b91c1c)',
            border: `1px solid ${msg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
          }}>
            {msg.text}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          {/* Client ID */}
          <div className="as-form-group">
            <label className="as-form-label">Client ID *</label>
            <input
              type="text"
              placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
              className="as-form-input"
              value={form['payos.client_id']}
              onChange={e => setForm(f => ({ ...f, 'payos.client_id': e.target.value }))}
            />
            <div style={{ fontSize: 11, color: 'var(--dark-muted, #9ca3af)', marginTop: 4 }}>Obtained from PayOS Merchant Dashboard &gt; Kênh thanh toán.</div>
          </div>

          {/* Environment */}
          <div className="as-form-group">
            <label className="as-form-label">Gateway Environment</label>
            <select
              className="as-form-input"
              value={form['payos.environment']}
              onChange={e => setForm(f => ({ ...f, 'payos.environment': e.target.value }))}
            >
              <option value="sandbox">Sandbox (Testing / Development)</option>
              <option value="production">Production (Live Transactions)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          {/* API Key */}
          <div className="as-form-group">
            <label className="as-form-label">API Key *</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showApiKey ? 'text' : 'password'}
                placeholder="Enter PayOS API Key..."
                className="as-form-input"
                value={form['payos.api_key']}
                onChange={e => setForm(f => ({ ...f, 'payos.api_key': e.target.value }))}
                style={{ paddingRight: 60 }}
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: 'var(--dark-muted, #6b7280)', cursor: 'pointer' }}
              >
                {showApiKey ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {/* Checksum Key */}
          <div className="as-form-group">
            <label className="as-form-label">Checksum Key *</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showChecksum ? 'text' : 'password'}
                placeholder="Enter Checksum Key..."
                className="as-form-input"
                value={form['payos.checksum_key']}
                onChange={e => setForm(f => ({ ...f, 'payos.checksum_key': e.target.value }))}
                style={{ paddingRight: 60 }}
              />
              <button
                type="button"
                onClick={() => setShowChecksum(!showChecksum)}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: 'var(--dark-muted, #6b7280)', cursor: 'pointer' }}
              >
                {showChecksum ? 'Hide' : 'Show'}
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--dark-muted, #9ca3af)', marginTop: 4 }}>Used to sign payment links and verify webhook callbacks securely via HMAC-SHA256.</div>
          </div>
        </div>

        {/* Webhook URL Card */}
        <div style={{ background: 'var(--dark-inset, #f8fafc)', border: '1px solid var(--dark-border, #e2e8f0)', borderRadius: 10, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--dark-title, #1e293b)', marginBottom: 6 }}>
            🔗 PayOS Webhook URL (For IPN / Auto-Activation)
          </div>
          <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--dark-muted, #64748b)' }}>
            Paste this URL into your PayOS Merchant Dashboard (Kênh thanh toán &gt; Webhook URL) to receive instant payment notifications:
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="as-form-input"
              style={{ background: 'var(--color-surface)', fontFamily: 'monospace', fontSize: 12.5 }}
            />
            <button
              type="button"
              onClick={handleCopyWebhook}
              style={{
                padding: '9px 16px', borderRadius: 8, background: copied ? '#059669' : '#6366f1', color: '#fff',
                border: 'none', fontWeight: 600, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s',
              }}
            >
              {copied ? '✓ Copied!' : 'Copy URL'}
            </button>
          </div>
        </div>
      </div>

      <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          type="button"
          onClick={handleTest}
          disabled={testing}
          style={{
            padding: '9px 16px', borderRadius: 8, background: 'var(--dark-inset, #f3f4f6)', border: '1px solid var(--dark-control, #d1d5db)',
            color: 'var(--dark-copy, #374151)', fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          {testing ? 'Testing...' : '⚡ Test Connection'}
        </button>

        <button
          type="button"
          className="as-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save PayOS Configuration'}
        </button>
      </div>
    </div>
  );
}
