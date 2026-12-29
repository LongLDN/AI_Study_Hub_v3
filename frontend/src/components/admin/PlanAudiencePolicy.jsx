import { useConfirm } from '../common/ConfirmModal';
const choices = {
  SIGNUP: ['New subscriptions', 'Show this version on the pricing page for new purchases.'],
  RENEWAL: ['Expired subscriptions', 'Switch when the student subscribes again.'],
  NOW: ['Apply immediately', 'Change benefits immediately, keeping the existing end date.'],
  AFTER_EXPIRY: ['Apply after expiry', 'Keep current benefits through the last day of this term.'],
};

export function describePolicy(actions) {
  return actions.map(action => choices[action][0]).join(' · ');
}

const groups = [
  ['CURRENT', 'Current subscribers'],
  ['EXPIRED', 'Expired subscriptions'],
  ['PROSPECT', 'Students without this plan'],
];

export function PlanAudienceGroups({ members, error }) {
  return <section className="admin-plan-card plan-audiences">
    <h3>Audience groups</h3>
    {error && <p className="error-message" role="alert">{error}</p>}
    {!members && !error && <p role="status">Loading groups…</p>}
    {members && groups.map(([code, label]) => {
      const people = members.filter(person => person.audience === code);
      return <details key={code}>
        <summary>{label} <span>{people.length}</span></summary>
        {people.length ? <ul>{people.map(person => <li key={person.id}>
          <span><strong>{person.name}</strong><small>{person.email}</small>
            {person.pendingVersion && <small>Scheduled for v{person.pendingVersion} · {person.switchDate || 'on reactivation'}</small>}
          </span>
          {person.versionNo && <small>v{person.versionNo} · {person.endDate}</small>}
        </li>)}</ul> : <p>No students in this group.</p>}
      </details>;
    })}
  </section>;
}

export default function PlanAudiencePolicy({ plan, members, onChange, disabled, onSave }) {
  const ask = useConfirm();
  const basic = plan.isStarter || plan.code === 'BASIC';
  const available = basic ? ['SIGNUP', 'NOW'] : Object.keys(choices);
  const all = available.filter(action => action !== 'AFTER_EXPIRY');
  const selected = plan.actions;
  const count = group => members?.filter(person => person.audience === group).length || 0;
  const affected = (selected.includes('NOW') || selected.includes('AFTER_EXPIRY') ? count('CURRENT') : 0)
    + (selected.includes('RENEWAL') ? count('EXPIRED') : 0);

  function toggle(action) {
    const opposite = { NOW: 'AFTER_EXPIRY', AFTER_EXPIRY: 'NOW' };
    onChange(selected.includes(action)
      ? selected.filter(item => item !== action)
      : [...selected.filter(item => item !== opposite[action]), action]);
  }

  async function confirmSave() {
    const lines = [`Publish ${plan.code} v${plan.latestNo + 1}?`];
    if (selected.includes('NOW')) lines.push(`Update immediately: ${count('CURRENT')}`);
    if (selected.includes('AFTER_EXPIRY')) lines.push(`Switch after this term: ${count('CURRENT')}`);
    if (selected.includes('RENEWAL')) lines.push(`Switch on reactivation: ${count('EXPIRED')}`);
    lines.push(selected.includes('SIGNUP') ? 'Future sign-ups will receive this version.' : 'New subscriptions will keep the current offer.');
    if (await ask({
      title: 'Publish plan?', confirmLabel: 'Publish',
      message: lines.join('\n'),
    })) onSave(affected);
  }

  return <section className="plan-policy">
    <fieldset disabled={disabled}>
      <legend>Who receives this update?</legend>
      <p>Choose who receives v{plan.latestNo + 1}. Select one timing for current subscribers.</p>
      <label className="plan-scope">
        <input type="checkbox" checked={all.every(action => selected.includes(action))}
          onChange={event => onChange(event.target.checked ? all : [])} />
        <strong>Select all groups · update active plans now</strong>
      </label>
      {available.filter(action => !['NOW', 'AFTER_EXPIRY'].includes(action)).map(action =>
        <label key={action} className="plan-scope">
          <input type="checkbox" checked={selected.includes(action)} onChange={() => toggle(action)} />
          <span><strong>{plan.isStarter ? 'New accounts' : choices[action][0]}</strong><small>{plan.isStarter ? 'Give new students this version for life at registration.' : choices[action][1]}</small></span>
        </label>
      )}
      <div className="plan-timing">
        <strong>Current subscribers {members && '(' + count('CURRENT') + ')'}</strong>
        {[['', 'Keep existing terms', 'Exclude this group from the update.'], ['NOW', ...choices.NOW],
          ...(!basic ? [['AFTER_EXPIRY', ...choices.AFTER_EXPIRY]] : [])].map(([action, label, hint]) =>
          <label className="plan-scope" key={action}>
            <input type="radio" name="plan-timing" checked={action ? selected.includes(action) : !selected.some(a => a === 'NOW' || a === 'AFTER_EXPIRY')}
              onChange={() => action ? toggle(action) : onChange(selected.filter(a => a !== 'NOW' && a !== 'AFTER_EXPIRY'))} />
            <span><strong>{label}</strong><small>{hint}</small></span>
          </label>)}
      </div>
    </fieldset>
    <div className="plan-save-row">
      <span>{!members ? 'Audience count unavailable' : selected.length ? `${affected} existing subscriptions affected` : 'Select at least one group'}</span>
      <button type="button" className="as-save-btn" disabled={disabled || !members || !selected.length}
        onClick={confirmSave}>{disabled ? 'Saving…' : 'Publish v' + (plan.latestNo + 1)}</button>
    </div>
  </section>;
}
