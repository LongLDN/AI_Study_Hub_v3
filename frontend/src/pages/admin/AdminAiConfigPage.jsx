import { useConfirm } from '../../components/common/ConfirmModal';
import { useRef } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Bot, Workflow, MessagesSquare, TextQuote } from 'lucide-react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import AiRoutingPanel from '../../components/admin/settings/AiRoutingPanel';
import AdminAiTasksPage from './AdminAiTasksPage';
import AdminPromptsPage from './AdminPromptsPage';
import AdminConversationHistoryPage from './AdminConversationHistoryPage';
import './AdminAiConfigPage.css';

const tabs = [
  ['models', 'AI Models', Bot, AiRoutingPanel, 'Choose a model to edit its connection and JSON settings.'],
  ['tasks', 'AI Tasks', Workflow, AdminAiTasksPage, 'Assign primary and fallback models to supported tasks.'],
  ['prompts', 'AI Prompts', TextQuote, AdminPromptsPage, 'Edit instructions while keeping required variables intact.'],
  ['chat', 'AI Chat', MessagesSquare, AdminConversationHistoryPage, 'Review AI Tutor conversations in read-only mode.'],
];

export default function AdminAiConfigPage() {
  const ask = useConfirm();
  const { section = 'models' } = useParams();
  const navigate = useNavigate();
  const bar = useRef(null);
  const page = useRef(null);
  const current = tabs.find(([id]) => id === section);
  if (!current) return <Navigate to="/admin/ai-config" replace />;
  const [, label, , Panel, description] = current;
  async function select(id) {
    if (id === section) return;
    if (page.current?.querySelector('[data-dirty="true"]') && !await ask({
      title: 'Discard changes?', confirmLabel: 'Discard', danger: true,
      message: 'Discard unsaved changes on this tab?',
    })) return;
    navigate('/admin/ai-config/' + id);
  }
  function keyDown(event, index) {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    const i = (next + tabs.length) % tabs.length;
    bar.current.children[i].focus();
    select(tabs[i][0]);
  }
  return <div className="admin-page ai-config" ref={page}>
    <AdminPageHeader title="AI Config" description={description} />
    <div className="admin-settings-stack">
      <div className="admin-settings-tabs" role="tablist" aria-label="AI Config" ref={bar}>
        {tabs.map(([id, name, Icon], index) => <button key={id} type="button" role="tab"
          id={'tab-' + id} aria-selected={section === id} tabIndex={section === id ? 0 : -1}
          aria-controls="ai-config-panel" onClick={() => select(id)} onKeyDown={event => keyDown(event,index)}>
          <Icon size={18} aria-hidden="true" />{name}
        </button>)}
      </div>
      <section className="admin-settings-surface" id="ai-config-panel" role="tabpanel" aria-label={label}>
        <Panel />
      </section>
    </div>
  </div>;
}
