import { readPlanFeatures } from '../../utils/planFeatures';
import { useConfirm } from '../common/ConfirmModal';
import { History, ListChecks, Plus, Save, SlidersHorizontal, Trash2, UserPlus, Wand2, X } from 'lucide-react';
import PlanAudiencePolicy, { PlanAudienceGroups, describePolicy } from './PlanAudiencePolicy';
import { useEffect, useState } from 'react';
import { adminService } from '../../services/adminService';
import { formatStorageMb } from '../../utils/formatStorage';

const SUGGESTED_FEATURES = {
  BASIC: [
    { label: 'Free plan for starter usage.', included: true },
    { label: 'Priority support', included: false },
    { label: 'Advanced AI models', included: false },
  ],
  PLUS: [
    { label: 'Priority email support', included: true },
    { label: 'Smart citation generator', included: true },
  ],
  PRO: [
    { label: 'Advanced AI models', included: true },
    { label: 'Offline mode & sync', included: true },
    { label: '24/7 dedicated support', included: true },
  ],
};

const planFields = [
  ['price', 'Price (VND)', 0], ['durationMonth', 'Duration (months)', 1],
  ['maxStorage', 'Storage (MB)', 1], ['maxQuiz', 'Quizzes per month', -1],
  ['monthlyDiscount', 'Monthly discount (%)', 0], ['yearlyDiscount', 'Yearly discount (%)', 0],
];

function PlanFields({ value, onChange }) {
  const ask = useConfirm();
  const { features, isStarter, code } = value;
  const suggested = SUGGESTED_FEATURES[code];
  function editFeature(index, changes) {
    onChange('features', features.map((item, i) => i === index ? { ...item, ...changes } : item));
  }
  async function loadSuggested() {
    if (features.length && !await ask({
      title: 'Replace features?', confirmLabel: 'Replace', danger: true,
      message: 'Replace the current feature list with the built-in suggestions for ' + code + '?',
    })) return;
    onChange('features', suggested.map(item => ({ ...item })));
  }
  return <>
    <section className="plan-block">
      <h3><SlidersHorizontal size={18}/> Pricing &amp; limits</h3>
      <div className="admin-plan-fields">
        {planFields.map(([field, label, min]) => {
          const discount = field.endsWith('Discount');
          if (discount && isStarter) return null;
          const lifetime = isStarter && field === 'durationMonth';
          return <label className="as-form-group as-form-label" key={field}>
            {lifetime ? 'Duration' : label}
            <input className="as-form-input" type={lifetime ? 'text' : 'number'}
              disabled={lifetime || (isStarter && field === 'price')}
              min={min} max={discount ? 100 : undefined} step={discount ? 0.01 : 1}
              value={lifetime ? 'Lifetime' : value[field] ?? 0}
              onChange={e => {
                const number = Number(e.target.value);
                onChange(field, discount ? Math.min(100, Math.max(0, number)) : number);
              }}/>
          </label>;
        })}
      </div>
      {!isStarter && <div className="plan-prices">
        {['Monthly', 'Yearly'].map(period => {
          const original = value.price * (period === 'Monthly' ? 1 : 12);
          const discount = value[period.toLowerCase() + 'Discount'] || 0;
          return <div key={period}>
            <span>{period} price</span>
            <strong>{Math.round(original * (1 - discount / 100)).toLocaleString('vi-VN')}₫</strong>
            {discount > 0 && <del>{original.toLocaleString('vi-VN')}₫</del>}
          </div>;
        })}
      </div>}
    </section>
    <section className="plan-block">
      <div className="plan-feature-heading">
        <h3><ListChecks size={19}/> Plan features</h3>
        {suggested && <button type="button" className="plan-suggest" onClick={loadSuggested}
          title={'Replace the list with built-in suggestions for ' + code}><Wand2 size={15}/> Use suggestions</button>}
      </div>
      <p className="plan-version-help">Check the features included in this plan. Storage and quiz limits appear automatically.</p>
      {features.map((feature, index) => {
        const name = feature.label || 'feature ' + (index + 1);
        return <div className="plan-feature-row" key={index}>
          <input type="checkbox" checked={!!feature.included} aria-label={'Include ' + name}
            onChange={e => editFeature(index, { included: e.target.checked })}/>
          <input className="as-form-input" aria-label={'Feature ' + (index + 1)} value={feature.label}
            placeholder="Feature name" onChange={e => editFeature(index, { label: e.target.value })}/>
          <button type="button" className="plan-remove" title={'Remove ' + name} aria-label={'Remove ' + name}
            onClick={() => onChange('features', features.filter((_, i) => i !== index))}>
            <Trash2 size={17} aria-hidden="true"/>
          </button>
        </div>;
      })}
      <button className="plan-add-feature" type="button"
        onClick={() => onChange('features', [...features, { label: 'New feature', included: true }])}>
        <Plus size={16}/> Add Feature
      </button>
    </section>
  </>;
}

export default function SubscriptionSettings() {
  const [plans, setPlans] = useState([]);
  const [starterId, setStarterId] = useState('');
  const starter = plans.find(item => item.isStarter);
  const eligible = plans.filter(item => item.versions.some(v => v.isActive && Number(v.price) === 0));
  const [selectedCode, setSelectedCode] = useState('');
  const plan = plans.find(item => item.code === selectedCode) || plans[0];
  const [audienceState, setAudienceState] = useState({ planId: null, members: null, error: '' });
  const audienceMembers = audienceState.planId === plan?.planId ? audienceState.members : null;
  const audienceError = audienceState.planId === plan?.planId ? audienceState.error : '';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [deleteConfirmModal, setDeleteConfirmModal] = useState(null);
  const [subscriberModal, setSubscriberModal] = useState(null);
  const [subscriberLoading, setSubscriberLoading] = useState(false);
  const [selectedSubscriptions, setSelectedSubscriptions] = useState([]);
  const [migrating, setMigrating] = useState(false);
  const [migrateResult, setMigrateResult] = useState(null);
  const [showCreatePlan, setShowCreatePlan] = useState(false);
  const [newPlan, setNewPlan] = useState({
    planName: '',
    price: 0,
    durationMonth: 1,
    monthlyDiscount: 0,
    yearlyDiscount: 0,
    maxStorage: 1024,
    maxQuiz: 10,
    features: [{ label: 'New plan benefit', included: true }],
  });

  const loadPlans = async () => {
    setLoading(true);
    try {
      const rows = await adminService.getPlanVersions();
      setStarterId(String(rows.find(row => row.isStarter)?.planId ?? ''));
      const grouped = rows.reduce((acc, row) => {
        acc[row.plan] ||= { code: row.plan, planId: row.planId, versions: [] };
        if (row.versionId) acc[row.plan].versions.push(row);
        return acc;
      }, {});
      setPlans(Object.values(grouped).map(group => {
        const active = group.versions.find(version => version.isActive) || group.versions[0] || {};
        const features = readPlanFeatures(active.featuresJson);
        const latestNo = Math.max(0, ...group.versions.map(version => version.versionNo));
        return { ...group, ...active, latestNo, actions: ['SIGNUP'], features };
      }));
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load plan versions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadPlans(); }, []);

  useEffect(() => {
    if (!plan?.planId) return;
    let current = true;
    adminService.getPlanAudiences(plan.planId)
      .then(rows => { if (current) setAudienceState({ planId: plan.planId, members: rows, error: '' }); })
      .catch(err => { if (current) setAudienceState({ planId: plan.planId, members: null, error: err.message || 'Could not load audience groups.' }); });
    return () => { current = false; };
  }, [plan?.planId, plan?.latestNo]);

  async function saveStarter() {
    setSaving('STARTER');
    setError('');
    setSuccess('');
    try {
      await adminService.setStarterPlan(starterId);
      setPlans(previous => previous.map(item => ({ ...item, isStarter: String(item.planId) === starterId })));
      setSuccess('Starter plan saved. Existing subscriptions are unchanged.');
    } catch (err) {
      setError(err.message || 'Could not save starter plan.');
    } finally {
      setSaving('');
    }
  }

  const change = (code, field, value) => setPlans(prev => prev.map(plan =>
    plan.code === code ? { ...plan, [field]: value } : plan));
  const changeNewPlan = (field, value) => setNewPlan(prev => ({ ...prev, [field]: value }));

  const save = async (plan, expectedCount) => {
    setSaving(plan.code); setError(''); setSuccess('');
    try {
      await adminService.updatePaymentPlan(plan.code, {
        actions: plan.actions, expectedCount, expectedVersion: plan.latestNo,
        price: Number(plan.price || 0), durationMonth: Number(plan.durationMonth || 1),
        monthlyDiscount: Number(plan.monthlyDiscount || 0), yearlyDiscount: Number(plan.yearlyDiscount || 0),
        maxStorage: Number(plan.maxStorage || 1024), maxQuiz: Number(plan.maxQuiz ?? 10),
        featuresJson: JSON.stringify(plan.features || []),
      });
      await loadPlans();
      setSuccess(`Published ${plan.code}. Audience: ${describePolicy(plan.actions)}.`);
    } catch (err) { setError(err.message || 'Could not create plan version.'); }
    finally { setSaving(''); }
  };

  const createPlan = async () => {
    setSaving('NEW_PLAN'); setError(''); setSuccess('');
    try {
      const created = await adminService.createPaymentPlan({
        planName: newPlan.planName,
        price: Number(newPlan.price || 0),
        durationMonth: Number(newPlan.durationMonth || 1),
        monthlyDiscount: Number(newPlan.monthlyDiscount || 0),
        yearlyDiscount: Number(newPlan.yearlyDiscount || 0),
        maxStorage: Number(newPlan.maxStorage || 1024),
        maxQuiz: Number(newPlan.maxQuiz ?? 10),
        featuresJson: JSON.stringify(newPlan.features || []),
      });
      await loadPlans();
      setSelectedCode(created.plan);
      setSuccess(`Created ${newPlan.planName} plan.`);
      setShowCreatePlan(false);
      setNewPlan({
        planName: '',
        price: 0,
        durationMonth: 1,
        monthlyDiscount: 0,
        yearlyDiscount: 0,
        maxStorage: 1024,
        maxQuiz: 10,
        features: [{ label: 'New plan benefit', included: true }],
      });
    } catch (err) { setError(err.message || 'Could not create plan.'); }
    finally { setSaving(''); }
  };

  const handleDeletePlan = async (planId, planCode) => {
    setSaving(planCode); setError(''); setSuccess('');
    setDeleteConfirmModal(null);
    try {
      await adminService.deletePaymentPlan(planId);
      await loadPlans();
      setSuccess(`Deleted ${planCode} plan successfully.`);
    } catch (err) {
      setError(err.message || `Could not delete ${planCode} plan.`);
    } finally {
      setSaving('');
    }
  };

  const openSubscribers = async (plan, version) => {
    if (!version?.versionId) return;
    const versions = plan.versions || [version];
    setSelectedSubscriptions([]);
    setMigrateResult(null);
    setSubscriberModal({ plan: plan.code, versions, version, subscribers: [], error: '' });
    setSubscriberLoading(true);
    try {
      const subscribers = await adminService.getPlanVersionSubscribers(version.versionId);
      setSubscriberModal({ plan: plan.code, versions, version, subscribers: Array.isArray(subscribers) ? subscribers : [], error: '' });
    } catch (err) {
      setSubscriberModal({ plan: plan.code, versions, version, subscribers: [], error: err.message || 'Could not load subscribers.' });
    } finally {
      setSubscriberLoading(false);
    }
  };

  const toggleSubscription = (subscriptionId) => {
    setSelectedSubscriptions(prev => prev.includes(subscriptionId)
      ? prev.filter(id => id !== subscriptionId)
      : [...prev, subscriptionId]);
  };

  // Passing no ids migrates the whole version, so "select all" sends null rather than a list.
  const migrateSubscribers = async (subscriptionIds) => {
    if (!subscriberModal?.version?.versionId) return;
    setMigrating(true); setMigrateResult(null);
    try {
      const result = await adminService.migratePlanVersion(subscriberModal.version.versionId, subscriptionIds);
      setMigrateResult(result);
      setSelectedSubscriptions([]);
      await loadPlans();
      const refreshed = await adminService.getPlanVersionSubscribers(subscriberModal.version.versionId);
      setSubscriberModal(prev => prev && { ...prev, subscribers: Array.isArray(refreshed) ? refreshed : [] });
    } catch (err) {
      setMigrateResult({ error: err.message || 'Could not migrate subscribers.' });
    } finally {
      setMigrating(false);
    }
  };

  // The active version is the migration target, so it has nothing to move onto.
  const activeVersion = (subscriberModal?.versions || []).find(version => version.isActive)
    || (subscriberModal?.versions || [])[0];
  const isActiveVersion = !subscriberModal
    || !activeVersion || activeVersion.versionNo <= subscriberModal.version.versionNo;
  const targetStorageMb = Number(activeVersion?.maxStorage);
  const overQuota = item => Number.isFinite(targetStorageMb)
    && Number(item?.usedStorageMb) > targetStorageMb;

  if (loading) return <div className="as-section"><div className="as-section-body">Loading plan versions...</div></div>;
  return <>
  {deleteConfirmModal && <div style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(15,23,42,0.42)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} onClick={() => setDeleteConfirmModal(null)}>
    <div style={{ width:'min(440px, 100%)', background:'var(--color-surface)', borderRadius:14, padding:24, boxShadow:'0 24px 60px rgba(15,23,42,0.24)' }} onClick={event => event.stopPropagation()}>
      <h3 style={{ margin:'0 0 10px', fontSize: 15, color:'var(--dark-title, #111827)' }}>Delete {deleteConfirmModal.planCode} Plan?</h3>
      <p style={{ margin:'0 0 20px', fontSize: 12.5, color:'var(--dark-copy, #4b5563)', lineHeight:1.5 }}>
        Are you sure you want to delete the <strong>{deleteConfirmModal.planCode}</strong> plan? This will delete all its versions. This action cannot be undone.
      </p>
      <div style={{ display:'flex', justifyContent:'flex-end', gap:12 }}>
        <button
          type="button"
          className="as-test-btn"
          style={{ margin:0 }}
          onClick={() => setDeleteConfirmModal(null)}
        >
          Cancel
        </button>
        <button
          type="button"
          className="as-save-btn"
          style={{ background:'#dc2626', borderColor:'#dc2626', color:'#fff', margin:0 }}
          disabled={saving !== ''}
          onClick={() => handleDeletePlan(deleteConfirmModal.planId, deleteConfirmModal.planCode)}
        >
          {saving !== '' ? 'Deleting...' : 'Delete'}
        </button>
      </div>
    </div>
  </div>}
  {subscriberModal && <div style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(15,23,42,0.42)', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} onClick={() => setSubscriberModal(null)}>
    <div style={{ width:'min(880px, 100%)', maxHeight:'82vh', overflow:'hidden', background:'var(--color-surface)', borderRadius:14, boxShadow:'0 24px 60px rgba(15,23,42,0.24)' }} onClick={event => event.stopPropagation()}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:16, padding:'20px 22px', borderBottom:'1px solid var(--dark-border, #ece8f5)' }}>
        <div>
          <h3 style={{ margin:0, fontSize: 15, color:'var(--dark-title, #111827)' }}>{subscriberModal.plan} v{subscriberModal.version.versionNo} Subscribers</h3>
          <p style={{ margin:'4px 0 0', fontSize:13, color:'var(--dark-muted, #6b7280)' }}>Subscription start and expiry dates for users on this version.</p>
        </div>
        <button type="button" className="compact-close" onClick={() => setSubscriberModal(null)} style={{ border:0, background:'transparent', color:'var(--dark-muted, #6b7280)', cursor:'pointer' }}>Close</button>
      </div>
      <div style={{ padding:22, overflow:'auto', maxHeight:'calc(82vh - 84px)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:16 }}>
          <label style={{ fontSize:13, fontWeight:700, color:'var(--dark-copy, #374151)' }}>Version</label>
          <select
            className="as-form-input"
            style={{ width:220 }}
            value={subscriberModal.version.versionId}
            onChange={event => {
              const nextVersion = (subscriberModal.versions || []).find(version => String(version.versionId) === event.target.value);
              if (nextVersion) openSubscribers({ code: subscriberModal.plan, versions: subscriberModal.versions }, nextVersion);
            }}
          >
            {(subscriberModal.versions || []).map(version => (
              <option key={version.versionId} value={version.versionId}>
                v{version.versionNo}{version.isActive ? ' Public' : ''} - {version.subscriberCount || 0} user(s)
              </option>
            ))}
          </select>
        </div>
        {subscriberLoading && <div style={{ color:'var(--dark-muted, #6b7280)' }}>Loading subscribers...</div>}
        {!subscriberLoading && subscriberModal.error && <div className="error-message" style={{ background:'var(--dark-danger-bg, #fee2e2)', padding:12, borderRadius:8 }}>{subscriberModal.error}</div>}
        {!subscriberLoading && !subscriberModal.error && migrateResult && (migrateResult.error
          ? <div className="error-message" style={{ background:'var(--dark-danger-bg, #fee2e2)', padding:12, borderRadius:8, marginBottom:12 }}>{migrateResult.error}</div>
          : <div style={{ color:'var(--dark-success, #15803d)', background:'var(--dark-success-bg, #dcfce7)', padding:12, borderRadius:8, marginBottom:12, fontSize:13 }}>
              Moved <strong>{migrateResult.migrated}</strong> subscriber(s) to v{migrateResult.toVersionNo} and notified them.
              {migrateResult.skipped?.length > 0 && <div style={{ color:'var(--dark-warning, #92400e)', marginTop:8 }}>
                Skipped {migrateResult.skipped.length} subscriber(s) already using more storage than the new version allows:
                {' '}{migrateResult.skipped.map(item => `${item.email || item.name} (${item.usedStorageMb}MB)`).join(', ')}.
              </div>}
            </div>)}
        {!subscriberLoading && !subscriberModal.error && !isActiveVersion && subscriberModal.subscribers.length > 0 && <div style={{ display:'flex', flexWrap:'wrap', gap:10, alignItems:'center', justifyContent:'space-between', background:'var(--dark-inset, #f8fafc)', border:'1px solid var(--dark-border, #e2e8f0)', borderRadius:10, padding:'10px 14px', marginBottom:12 }}>
          <span style={{ fontSize:13, color:'var(--dark-copy, #475569)' }}>
            {selectedSubscriptions.length > 0
              ? `${selectedSubscriptions.length} selected`
              : 'Select subscribers to move onto the active version, or move all of them.'}
          </span>
          <span style={{ display:'flex', gap:10 }}>
            <button type="button" className="as-test-btn" style={{ margin:0 }} disabled={migrating || selectedSubscriptions.length === 0}
              onClick={() => migrateSubscribers(selectedSubscriptions)}>
              {migrating ? 'Moving...' : 'Move selected'}
            </button>
            <button type="button" className="as-save-btn" style={{ margin:0 }} disabled={migrating}
              onClick={() => migrateSubscribers(null)}>
              {migrating ? 'Moving...' : 'Move all to public version'}
            </button>
          </span>
        </div>}
        {!subscriberLoading && !subscriberModal.error && <table style={{ width:'100%', borderCollapse:'collapse' }}>
          <thead><tr>{[isActiveVersion ? '' : 'Move','User','Email','Status','Storage used','End Date','Renewal Policy'].map((label, index) => <th key={index} style={{ textAlign:'left', padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #e5e7eb)', color:'var(--dark-muted, #6b7280)', fontSize:13 }}>{label}</th>)}</tr></thead>
          <tbody>
            {subscriberModal.subscribers.map(item => <tr key={item.subscriptionId}>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)' }}>
                {!isActiveVersion && <input type="checkbox" disabled={migrating}
                  checked={selectedSubscriptions.includes(item.subscriptionId)}
                  onChange={() => toggleSubscription(item.subscriptionId)} />}
              </td>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)', fontWeight:700, color:'var(--dark-title, #111827)' }}>{item.name || `User ${item.userId}`}</td>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)', color:'var(--dark-copy, #4b5563)' }}>{item.email}</td>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)', color:item.status === 'Active' ? 'var(--dark-success, #16a34a)' : '#f97316', fontWeight:700 }}>{item.status}</td>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)', color:overQuota(item) ? 'var(--dark-warning, #b45309)' : 'var(--dark-copy, #4b5563)', fontWeight:overQuota(item) ? 700 : 400 }}
                  title={overQuota(item) ? 'Uses more than the active version allows - will be skipped' : ''}>
                {formatStorageMb(item.usedStorageMb)}{overQuota(item) ? ' over quota' : ''}
              </td>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)', color:'var(--dark-copy, #4b5563)' }}>{item.endDate || '-'}</td>
              <td style={{ padding:'10px 8px', borderBottom:'1px solid var(--dark-border, #f3f4f6)', color:'var(--dark-copy, #4b5563)' }}>{item.renewalPolicy || 'KEEP_VERSION'}</td>
            </tr>)}
            {subscriberModal.subscribers.length === 0 && <tr><td colSpan="7" style={{ padding:18, color:'var(--dark-muted, #6b7280)', textAlign:'center' }}>No subscribers on this version.</td></tr>}
          </tbody>
        </table>}
      </div>
    </div>
  </div>}
  <div className="as-section">
    <div className="as-section-body">
      {error && <div className="error-message" style={{ background:'var(--dark-danger-bg, #fee2e2)', padding:12, borderRadius:8, marginBottom:16 }}>{error}</div>}
      {success && <div style={{ color:'var(--dark-success, #15803d)', background:'var(--dark-success-bg, #dcfce7)', padding:12, borderRadius:8, marginBottom:16 }}>{success}</div>}
      <section className="admin-plan-card admin-plan-toolbar plan-starter">
        <div style={{ flex: '1 1 240px' }}>
          <h3><UserPlus size={18}/> Starter plan</h3>
          <p className="plan-version-help">New students receive {starter?.code || 'the selected free plan'} for life. Existing accounts keep their plan.</p>
        </div>
        <label className="as-form-label">Free plan &middot; Lifetime
          <select className="as-form-input" value={starterId} disabled={Boolean(saving) || !eligible.length}
            onChange={event => { setStarterId(event.target.value); setSuccess(''); setError(''); }}>
            {!starter && <option value="" disabled>Choose a plan</option>}
            {eligible.map(item => <option key={item.planId} value={item.planId}>{item.code}</option>)}
          </select>
        </label>
        <button type="button" className="as-save-btn" onClick={saveStarter}
          disabled={Boolean(saving) || !starterId || starterId === String(starter?.planId)}>
          <Save size={16}/>{saving === 'STARTER' ? 'Saving…' : 'Save'}
        </button>
      </section>
      <div className="admin-plan-toolbar plan-picker">
        <label className="as-form-label">Plan
          <select className="as-form-input" value={showCreatePlan ? '' : plan?.code || ''} disabled={Boolean(saving) || !plans.length}
            onChange={event => { setSelectedCode(event.target.value); setShowCreatePlan(false); setSuccess(''); setError(''); }}>
            {(showCreatePlan || !plans.length) && <option value="" disabled>{showCreatePlan ? 'New plan' : 'No plans available'}</option>}
            {plans.map(item => <option key={item.code} value={item.code}>{item.code}</option>)}
          </select>
        </label>
        <button type="button" className="as-test-btn" disabled={Boolean(saving)} onClick={() => { setShowCreatePlan(!showCreatePlan); setSuccess(''); setError(''); }}>
          {showCreatePlan ? <><X size={16}/> Cancel</> : <><Plus size={16}/> Add Plan</>}
        </button>
      </div>
      {showCreatePlan && <div className="admin-plan-card plan-editor">
        <h3>Create new plan</h3>
        <label className="as-form-group as-form-label">Plan name
          <input className="as-form-input" value={newPlan.planName} onChange={e => changeNewPlan('planName', e.target.value)} placeholder="Premium"/>
        </label>
        <PlanFields value={newPlan} onChange={changeNewPlan}/>
        <div className="plan-create-actions">
          <button className="as-save-btn" disabled={Boolean(saving) || !newPlan.planName.trim()} onClick={createPlan}>
            <Plus size={16}/>{saving === 'NEW_PLAN' ? 'Saving…' : 'Create plan'}
          </button>
        </div>
      </div>}
      {!showCreatePlan && plan && <div className="admin-plan-workspace">
        <div className="admin-plan-card plan-editor">
          <div className="plan-editor-title">
            <h3>{plan.code} Plan</h3>
            <span>Public v{plan.versionNo || 1}</span>
            <small>{plan.subscriberCount || 0} {Number(plan.subscriberCount) === 1 ? 'subscriber' : 'subscribers'}</small>
          </div>
          <PlanFields value={plan} onChange={(field, value) => change(plan.code, field, value)}/>
        <PlanAudiencePolicy key={plan.planId} plan={plan} members={audienceMembers} disabled={Boolean(saving)} onChange={value => change(plan.code, 'actions', value)} onSave={count => save(plan, count)} />
          {plan.code !== 'BASIC' && !plan.isStarter ? (
            <button
              type="button"
              className="as-test-btn"
              style={{ background:'var(--dark-danger-bg, #fee2e2)', color:'var(--dark-danger, #dc2626)', borderColor:'#fca5a5' }}
              disabled={saving === plan.code || plan.versions.some(version => version.subscriberCount > 0)}
              onClick={() => setDeleteConfirmModal({ planId: plan.planId, planCode: plan.code })}
              title={plan.versions.some(version => version.subscriberCount > 0) ? "Cannot delete a plan with active or past subscribers" : "Delete this plan and all its versions"}
            >
              <Trash2 size={15}/> Delete Plan
            </button>
          ) : null}
        </div>
        <div className="admin-plan-side">
          <aside className="admin-plan-card">
            <h3><History size={18}/> Version history</h3>
            <p className="plan-version-help">Select a version to view subscribers.</p>
            {plan.versions.length === 0 && <p>No versions yet.</p>}
            {[...plan.versions].sort((a, b) => b.versionNo - a.versionNo).map(version =>
              <button type="button" key={version.versionId} className="admin-plan-version" onClick={() => openSubscribers(plan, version)}>
                <strong>v{version.versionNo}{version.isActive ? ' · Public' : version.policyActions && !version.policyActions.includes('SIGNUP') ? ' · Targeted' : ' · Previous'}</strong>
                <span>{Number(version.price).toLocaleString('vi-VN')}₫</span>
                {version.policyActions && <small className="plan-saved-scope">{describePolicy(version.policyActions.split(','))}</small>}
                <small className="plan-saved-scope">{version.effectiveFrom?.slice(0, 16)}{version.pendingCount > 0 && ` · ${version.pendingCount} pending`}</small>
                <span>{version.maxStorage} MB</span>
                <span>{version.subscriberCount || 0} {Number(version.subscriberCount) === 1 ? 'subscriber' : 'subscribers'}</span>
              </button>
            )}
          </aside>
          <PlanAudienceGroups members={audienceMembers} error={audienceError} />
        </div>
      </div>}
    </div>
  </div>
  </>;
}
