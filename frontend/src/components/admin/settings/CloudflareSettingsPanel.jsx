import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { CloudflareIcon } from '../../common/BrandIcons';

export default function CloudflareSettingsPanel() {
  const [form, setForm] = useState({
    'cloudflare.r2_account_id': '',
    'cloudflare.r2_access_key_id': '',
    'cloudflare.r2_secret_access_key': '',
    'cloudflare.r2_bucket': 'documents',
    'cloudflare.r2_public_url': '',
    'cloudflare.turnstile_site_key': '',
    'cloudflare.turnstile_secret_key': '',
  });
  const [showR2Secret, setShowR2Secret] = useState(false);
  const [showTurnstileSecret, setShowTurnstileSecret] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await adminService.getCategorySettings('CLOUDFLARE');
      setForm({
        'cloudflare.r2_account_id': data?.['cloudflare.r2_account_id']?.value || '',
        'cloudflare.r2_access_key_id': data?.['cloudflare.r2_access_key_id']?.value || '',
        'cloudflare.r2_secret_access_key': data?.['cloudflare.r2_secret_access_key']?.value || '',
        'cloudflare.r2_bucket': data?.['cloudflare.r2_bucket']?.value || 'documents',
        'cloudflare.r2_public_url': data?.['cloudflare.r2_public_url']?.value || '',
        'cloudflare.turnstile_site_key': data?.['cloudflare.turnstile_site_key']?.value || '',
        'cloudflare.turnstile_secret_key': data?.['cloudflare.turnstile_secret_key']?.value || '',
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Could not load Cloudflare settings.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleTest = async () => {
    try {
      setTesting(true);
      setMsg({ type: '', text: '' });
      const res = await adminService.testCloudflareSettings(form);
      if (res.success) {
        setMsg({ type: 'success', text: `✅ ${res.message}` });
      } else {
        setMsg({ type: 'error', text: `❌ ${res.message}` });
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Test failed.' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMsg({ type: '', text: '' });
      await adminService.updateCategorySettings('CLOUDFLARE', form);
      setMsg({ type: 'success', text: '✅ Cloudflare configuration saved successfully.' });
      await loadSettings();
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to save Cloudflare settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="as-section">
      <div className="as-section-header">
        <div className="as-section-icon" style={{ background: '#fff7ed', borderRadius: 10, padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CloudflareIcon size={26} />
        </div>
        <div>
          <h2 className="as-section-title">Cloudflare R2 Storage & Turnstile Protection</h2>
          <p className="as-section-desc">Manage Cloudflare R2 object storage credentials (S3-compatible, zero egress fees) and Turnstile bot protection keys.</p>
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

        {/* ── Sub-section: R2 Storage ── */}
        <div style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#1f2937', margin: '0 0 12px' }}>
            📦 Cloudflare R2 Object Storage (S3 API)
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginBottom: 14 }}>
            <div className="as-form-group">
              <label className="as-form-label">Account ID</label>
              <input
                type="text"
                placeholder="e.g. 1a2b3c4d5e6f7g8h9i0j..."
                className="as-form-input"
                value={form['cloudflare.r2_account_id']}
                onChange={e => setForm(f => ({ ...f, 'cloudflare.r2_account_id': e.target.value }))}
              />
            </div>

            <div className="as-form-group">
              <label className="as-form-label">Bucket Name</label>
              <input
                type="text"
                placeholder="documents"
                className="as-form-input"
                value={form['cloudflare.r2_bucket']}
                onChange={e => setForm(f => ({ ...f, 'cloudflare.r2_bucket': e.target.value }))}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginBottom: 14 }}>
            <div className="as-form-group">
              <label className="as-form-label">Access Key ID</label>
              <input
                type="text"
                placeholder="Enter R2 Access Key..."
                className="as-form-input"
                value={form['cloudflare.r2_access_key_id']}
                onChange={e => setForm(f => ({ ...f, 'cloudflare.r2_access_key_id': e.target.value }))}
              />
            </div>

            <div className="as-form-group">
              <label className="as-form-label">Secret Access Key</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showR2Secret ? 'text' : 'password'}
                  placeholder="Enter R2 Secret Key..."
                  className="as-form-input"
                  value={form['cloudflare.r2_secret_access_key']}
                  onChange={e => setForm(f => ({ ...f, 'cloudflare.r2_secret_access_key': e.target.value }))}
                  style={{ paddingRight: 60 }}
                />
                <button
                  type="button"
                  onClick={() => setShowR2Secret(!showR2Secret)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: '#6b7280', cursor: 'pointer' }}
                >
                  {showR2Secret ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          </div>

          <div className="as-form-group">
            <label className="as-form-label">Custom Public Domain / CDN URL (Optional)</label>
            <input
              type="text"
              placeholder="e.g. https://cdn.aistudyhub.com"
              className="as-form-input"
              value={form['cloudflare.r2_public_url']}
              onChange={e => setForm(f => ({ ...f, 'cloudflare.r2_public_url': e.target.value }))}
            />
          </div>
        </div>

        <div className="as-divider" style={{ margin: '20px 0' }} />

        {/* ── Sub-section: Turnstile Bot Protection ── */}
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#1f2937', margin: '0 0 12px' }}>
            🤖 Cloudflare Turnstile (Smart Captcha Bot Protection)
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            <div className="as-form-group">
              <label className="as-form-label">Turnstile Site Key</label>
              <input
                type="text"
                placeholder="0x4AAAAAA..."
                className="as-form-input"
                value={form['cloudflare.turnstile_site_key']}
                onChange={e => setForm(f => ({ ...f, 'cloudflare.turnstile_site_key': e.target.value }))}
              />
            </div>

            <div className="as-form-group">
              <label className="as-form-label">Turnstile Secret Key</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showTurnstileSecret ? 'text' : 'password'}
                  placeholder="0x4AAAAAA..."
                  className="as-form-input"
                  value={form['cloudflare.turnstile_secret_key']}
                  onChange={e => setForm(f => ({ ...f, 'cloudflare.turnstile_secret_key': e.target.value }))}
                  style={{ paddingRight: 60 }}
                />
                <button
                  type="button"
                  onClick={() => setShowTurnstileSecret(!showTurnstileSecret)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: '#6b7280', cursor: 'pointer' }}
                >
                  {showTurnstileSecret ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="as-section-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          type="button"
          onClick={handleTest}
          disabled={testing}
          style={{
            padding: '9px 16px', borderRadius: 8, background: '#f3f4f6', border: '1px solid #d1d5db',
            color: '#374151', fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          {testing ? 'Testing...' : '⚡ Test R2 Connection'}
        </button>

        <button
          type="button"
          className="as-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Cloudflare Configuration'}
        </button>
      </div>
    </div>
  );
}
