import AiProviderIcon from '../../components/common/AiProviderIcon';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList, FileText, Languages, MessagesSquare, RotateCcw, Save,
  ShieldCheck, Workflow,
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import '../../components/admin/settings/AiRoutingPanel.css';
import './AdminAiTasksPage.css';

const tasks = [
  ['default', 'Default', Workflow, 'Used by tasks set to inherit.'],
  ['chat', 'AI Tutor', MessagesSquare, 'Answers when students choose Auto.'],
  ['translate', 'Query translation', Languages, 'Translates queries for document search.'],
  ['summary', 'Document summary', FileText, 'Summarizes uploaded documents.'],
  ['moderation', 'Document moderation', ShieldCheck, 'Checks relevance to the subject.'],
  ['quiz', 'Quiz generation', ClipboardList, 'Creates practice questions.'],
];
const slots = ['Primary model', 'Fallback 1', 'Fallback 2'];

function checkSettings(result) {
  if (!Array.isArray(result?.models) || !result.routes || (result.models.length && !result.routes.default?.length)) {
    throw new Error('Could not load AI task assignments.');
  }
  return result;
}

export default function AdminAiTasksPage() {
  const [newTask, setNewTask] = useState('');
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const models = settings?.models || [];
  const routes = draft || settings?.routes;
  const dirty = draft && tasks.some(([key]) => String(draft[key] || []) !== String(settings.routes[key] || []));

  useEffect(() => {
    let active = true;
    adminService.getAiTasks().then(checkSettings)
      .then(data => { if (active) setSettings(data); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);

  const inherited = tasks.filter(([key]) => key !== 'default' && !routes?.[key]);
  function addAssignment() {
    if (!newTask || routes[newTask]) return;
    setDraft({ ...routes, [newTask]: [...routes.default] });
    setNewTask('');
    setError('');
    setNotice('Independent assignment added. Choose models below and save.');
  }

  function change(key, index, value) {
    if (key === newTask) setNewTask('');
    const next = { ...routes };
    if (index === 0 && !value) {
      delete next[key];
    } else {
      const refs = [...(routes[key] || [])];
      refs[index] = value;
      // A primary promoted from a fallback should only be tried once.
      next[key] = [...new Set(refs.filter(Boolean))];
    }
    setDraft(next);
    setError('');
    setNotice('');
  }

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await adminService.saveAiTasks({ revision: settings.revision, routes });
      setSettings(checkSettings(result));
      setDraft(null);
      setNotice('Assignments saved. New requests will use these models.');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function row([key, title, Icon, description]) {
    const global = key === 'default';
    const inherit = !routes[key];
    const refs = routes[key] || routes.default;
    const primary = models.find(m => m.id === routes.default[0]);
    return <div className="task-row" key={key} role="group" aria-label={title}>
      <div className="task-name">
        <Icon size={19} aria-hidden="true" />
        <div><h3>{title}</h3><small>{description}</small></div>
      </div>
      {slots.map((slot, index) => {
        const value = !index && inherit ? '' : refs[index] || '';
        const locked = index > 0 && (inherit || !refs[index - 1] || index >= models.length);
        const selected = models.find(model => model.id === refs[index]);
        return <label key={slot}>
          <span>{slot}</span>
          <span className="task-model-input">
            {selected && <AiProviderIcon model={selected} size={24} />}
            <select value={value} disabled={locked} aria-label={title + ' · ' + slot}
              onChange={e => change(key, index, e.target.value)}>
              {!index && !global && <option value="">Default · {primary?.name}</option>}
              {index > 0 && <option value="">None</option>}
              {models.map(model => <option key={model.id} value={model.id}
                disabled={index > 0 && value !== model.id && refs.includes(model.id)}>
                {model.name} · {model.provider}{model.selectable === false ? ' (hidden)' : ''}
              </option>)}
            </select>
          </span>
        </label>;
      })}
    </div>;
  }

  return <div className="ai-routing admin-ai-tasks" data-dirty={!!dirty}>
    <section className="as-section">
      {!settings && !error && <div className="ar-status" role="status">Loading assignments…</div>}
      {settings && !models.length && <div className="ar-empty"><p>
        <Link to="/admin/ai-config/models">Add a model in AI Models</Link> to start assigning tasks.</p>
      </div>}
      {models.length > 0 && <fieldset disabled={busy}>
        <div className="ar-line task-footer">
          <small>Assign an inherited task its own models. New types of work require a backend handler.</small>
          <select aria-label="Inherited task" disabled={!inherited.length} value={newTask} onChange={e => setNewTask(e.target.value)}>
            <option value="">{inherited.length ? 'Choose a task' : 'All tasks assigned'}</option>
            {inherited.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          <button type="button" disabled={!newTask} onClick={addAssignment}>Add task assignment</button>
        </div>
        <div className="task-row task-head" aria-hidden="true">
          <span>Task</span>{slots.map(name => <span key={name}>{name}</span>)}
        </div>
        {tasks.map(row)}
        <div className="ar-line task-footer">
          <small>Choose Default to inherit all three settings. Hidden models are available for automatic tasks.</small>
          <button type="button" disabled={!dirty} onClick={() => { setDraft(null); setNewTask(''); setError(''); }}>
            <RotateCcw size={14}/> Discard changes
          </button>
          <button type="button" className="ar-publish" disabled={!dirty} onClick={save}>
            <Save size={14}/> {busy ? 'Saving…' : 'Save assignments'}
          </button>
        </div>
      </fieldset>}
      {error && <div className="error-message ar-status ar-error" role="alert">{error}</div>}
      {notice && <div className="ar-status" role="status">{notice}</div>}
    </section>
  </div>;
}
