import { useState, useEffect } from 'react';
import { adminService } from '../../../services/adminService';
import { SupabaseIcon } from '../../common/BrandIcons';

export default function SupabaseSettingsPanel() {
  const [form, setForm] = useState({
    'supabase.url': 'https://kwrwaklgyawktmjmdsrt.supabase.co',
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
        'supabase.url': data?.['supabase.url']?.value || 'https://kwrwaklgyawktmjmdsrt.supabase.co',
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
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to save Supabase settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="as-section">
      <div className="as-section-header">
        <div className="as-section-icon" style={{ background: '#ecfdf5', borderRadius: 10, padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <SupabaseIcon size={26} />
        </div>
        <div>
          <h2 className="as-section-title">Supabase Storage & Database API</h2>
          <p className="as-section-desc">Manage Supabase cloud connection, Service Role Keys, and Storage Bucket for user-uploaded learning materials.</p>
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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 16 }}>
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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 20 }}>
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
                style={{ paddingRight: 60 }}
              />
              <button
                type="button"
                onClick={() => setShowServiceKey(!showServiceKey)}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: 12, color: '#6b7280', cursor: 'pointer' }}
              >
                {showServiceKey ? 'Hide' : 'Show'}
              </button>
            </div>
            <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>Required for server-side upload, signed download URLs, and bucket management.</div>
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
          {testing ? 'Testing...' : '⚡ Test Bucket Connection'}
        </button>

        <button
          type="button"
          className="as-save-btn"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Supabase Configuration'}
        </button>
      </div>
    </div>
  );
}
