import { Fragment, useEffect, useState } from 'react';
import { Cloud, Database, HardDrive } from 'lucide-react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import SupabaseSettingsPanel from '../../components/admin/settings/SupabaseSettingsPanel';
import CloudflareSettingsPanel from '../../components/admin/settings/CloudflareSettingsPanel';
import { adminService } from '../../services/adminService';

const providers = [
  ['supabase', 'Supabase Storage', 'Object bucket & signed download URLs', Database, SupabaseSettingsPanel],
  ['r2', 'Cloudflare R2', 'S3-compatible storage & Turnstile captcha', Cloud, CloudflareSettingsPanel],
];
const uses = [['provider', 'Original PDFs'], ['convertedProvider', 'Converted documents']];

export default function AdminStoragePage() {
  const [activeProvider, setActiveProvider] = useState(null);
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh(save = false) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = save ? await adminService.saveStorageSettings(draft) : await adminService.getStorageSettings();
      if (!data?.provider) throw new Error('Storage assignments unavailable.');
      setSaved(data);
      setDraft(prev => !save && prev.provider ? prev : {
        provider: data.provider, convertedProvider: data.convertedProvider || data.provider,
      });
      if (save) setNotice('Storage assignments saved.');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  useEffect(() => { refresh(); }, []);
  const ready = id => saved?.[id + 'Configured'];
  const assignedTo = id => uses
    .filter(([key]) => (saved?.[key] || saved?.provider) === id)
    .map(([, label]) => label);

  return <div className="admin-page storage-page">
    <AdminPageHeader title="Storage" description="Manage providers and choose where new documents are stored." />

    <section className="as-section storage-destinations">
      <div className="as-section-header">
        <div className="as-section-icon"><HardDrive size={20} aria-hidden="true" /></div>
        <div>
          <h2 className="as-section-title">Upload destinations</h2>
          <p className="as-section-desc">Converted documents include Word and PowerPoint files saved as PDFs. Switching providers does not move existing files; keep original buckets connected to retain access.</p>
        </div>
      </div>
      <div className="as-section-body">
        <div className="storage-uses">
          {uses.map(([key, label]) => <label className="as-form-label" key={key}>{label}
            <select className="as-form-input" disabled={busy || !saved} value={draft[key] || ''}
              onChange={e => { setDraft({ ...draft, [key]: e.target.value }); setNotice(''); setError(''); }}>
              {!draft[key] && <option value="">Select provider</option>}
              {providers.map(([id, name]) => <option key={id} value={id} disabled={!ready(id)}>{name}{ready(id) ? '' : ' · Setup required'}</option>)}
            </select>
          </label>)}
        </div>
      </div>
      <div className="as-section-footer storage-footer">
        <div className="storage-feedback">
          {error && <p className="error-message storage-alert" role="alert">{error}</p>}
          {!error && notice && <p className="storage-notice" role="status">{notice}</p>}
          {!error && !notice && <span className="storage-hint">Applies to newly uploaded documents only.</span>}
        </div>
        <button className="as-save-btn" type="button" disabled={busy || !saved || uses.some(([key]) => !ready(draft[key]))}
          onClick={() => refresh(true)}>Save destinations</button>
      </div>
    </section>

    <div className="storage-providers-head">
      <h3>Providers</h3>
      <p>Configure credentials and test bucket connectivity without leaving this page.</p>
    </div>

    <div className="storage-providers">
      {providers.map(([id, name, desc, Icon, Panel]) => {
        const roles = assignedTo(id);
        const open = activeProvider === id;
        return <Fragment key={id}>
          <button type="button" className="as-section storage-provider"
            aria-expanded={open} aria-controls={id + '-settings'}
            onClick={() => setActiveProvider(open ? null : id)}>
            <span className={`storage-provider-icon is-${id}`}><Icon size={19} aria-hidden="true" /></span>
            <span className="storage-provider-meta">
              <strong>{name}</strong>
              <small>{roles.length ? `Used for: ${roles.join(' · ')}` : desc}</small>
            </span>
            <span className={`storage-badge ${!saved ? 'is-muted' : ready(id) ? 'is-ready' : 'is-pending'}`}>
              {!saved ? 'Checking…' : ready(id) ? 'Configured' : 'Setup required'}
            </span>
          </button>
          <div className="as-section storage-provider-body" id={id + '-settings'} hidden={!open}>
            <Panel onSaved={() => refresh()} embedded />
          </div>
        </Fragment>;
      })}
    </div>
  </div>;
}
