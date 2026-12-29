import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { Database, Eye, EyeOff, Save, Zap } from 'lucide-react';

export default function SupabaseSettingsPanel({ onSaved, embedded = false }) {
  const [form, setForm] = useState({
    'supabase.url': '',
    'supabase.anon_key': '',
    'supabase.service_key': '',
    'supabase.bucket': 'documents',
  });
  const [showServiceKey, setShowServiceKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await adminService.getCategorySettings('SUPABASE');
      setForm({
        'supabase.url': data?.['supabase.url']?.value || '',
        'supabase.anon_key': data?.['supabase.anon_key']?.value || '',
        'supabase.service_key': data?.['supabase.service_key']?.value || '',
        'supabase.bucket': data?.['supabase.bucket']?.value || 'documents',
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Could not load Supabase settings.' });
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
      const res = await adminService.testSupabaseSettings(form);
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
      await adminService.updateCategorySettings('SUPABASE', form);
      setMsg({ type: 'success', text: '✅ Supabase configuration saved successfully.' });
      await loadSettings();
      onSaved?.();
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to save Supabase settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="as-section">
      {!embedded && (
        <div className="as-section-header">
          <div className="as-section-icon"><Database size={21} aria-hidden="true" /></div>
          <div>
            <h2 className="as-section-title">Supabase Storage & Database API</h2>
            <p className="as-section-desc">Manage Supabase cloud connection, Service Role Keys, and Storage Bucket for user-uploaded learning materials.</p>
          </div>
        </div>
      )}

      <div className="as-section-body">
        {msg.text && (
          <div className={msg.type === "error" ? "error-message" : undefined}
            role="status"
            style={{
              padding: '10px 14px', borderRadius: 10, fontSize: 13,
              background: msg.type === 'success' ? 'var(--dark-success-bg, #ecfdf5)' : 'var(--dark-danger-bg, #fef2f2)',
              color: msg.type === 'success' ? 'var(--dark-success, #047857)' : 'var(--dark-danger, #b91c1c)',
              border: `1px solid ${msg.type === 'success' ? 'var(--dark-success, #059669)' : 'var(--dark-danger, #dc2626)'}`,
            }}
          >
            {msg.text}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label">Supabase Project URL *</label>
            <input
              type="text"
              placeholder="https://xyzcompany.supabase.co"
              className="as-form-input"
              value={form['supabase.url']}
              onChange={e => setForm(f => ({ ...f, 'supabase.url': e.target.value }))}
            />
          </div>

          <div className="as-form-group">
            <label className="as-form-label">Storage Bucket Name</label>
            <input
              type="text"
              placeholder="documents"
              className="as-form-input"
              value={form['supabase.bucket']}
              onChange={e => setForm(f => ({ ...f, 'supabase.bucket': e.target.value }))}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          <div className="as-form-group">
            <label className="as-form-label">Anon / Public API Key</label>
            <input
              type="password"
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              className="as-form-input"
              value={form['supabase.anon_key']}
              onChange={e => setForm(f => ({ ...f, 'supabase.anon_key': e.target.value }))}
            />
          </div>

          <div className="as-form-group">
            <label className="as-form-label">Service Role Secret Key *</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showServiceKey ? 'text' : 'password'}
                placeholder="Enter Service Role Key..."
                className="as-form-input"
                value={form['supabase.service_key']}
                onChange={e => setForm(f => ({ ...f, 'supabase.service_key': e.target.value }))}
                style={{ paddingRight: 92 }}
              />
              <button
                type="button"
                className="as-email-toggle-pass"
                aria-label={showServiceKey ? 'Hide service key' : 'Show service key'}
                title={showServiceKey ? 'Hide service key' : 'Show service key'}
                onClick={() => setShowServiceKey(!showServiceKey)}
              >
                {showServiceKey ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                <span>{showServiceKey ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--dark-muted, #9ca3af)', marginTop: 4 }}>Required for server-side upload, signed download URLs, and bucket management.</div>
          </div>
        </div>
      </div>

      <div className="as-section-footer storage-panel-footer">
        <button
          type="button"
          className="storage-test-btn"
          onClick={handleTest}
          disabled={testing}
        >
          <Zap size={14} aria-hidden="true" />
          <span>{testing ? 'Testing...' : 'Test Bucket Connection'}</span>
        </button>

        <button
          type="button"
          className="as-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          <Save size={15} aria-hidden="true" />
          <span>{saving ? 'Saving...' : 'Save Supabase Configuration'}</span>
        </button>
      </div>
    </div>
  );
}
