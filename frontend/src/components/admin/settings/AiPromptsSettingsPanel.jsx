import { useEffect, useRef, useState } from 'react';
import { LayoutTemplate, Eye, Save, RotateCcw, MessagesSquare, FileText, ClipboardList, ShieldCheck, Languages, GraduationCap } from 'lucide-react';
import { adminService } from '../../../services/adminService';
import './AiRoutingPanel.css';

const icons = { ai_tutor: MessagesSquare, summary: FileText, quiz_generation: ClipboardList,
  moderation: ShieldCheck, translate: Languages, grading: GraduationCap };
const variables = text => text.match(/\{[A-Za-z_][A-Za-z_0-9]*\}/g) || [];
const templates = [
  ['ai_tutor', 'AI Tutor', ['question', 'subject_name', 'context']],
  ['summary', 'Document summary', ['document_text']],
  ['quiz_generation', 'Quiz generation', ['document_text', 'title', 'subject_name', 'num_questions', 'question_type', 'difficulty']],
  ['moderation', 'Document moderation', ['title', 'summary_text', 'subject_name', 'subject_code', 'subject_description']],
  ['translate', 'Query translation', ['message']],
  ['grading', 'Grading rubric', ['question', 'subject_name', 'correct_answer', 'student_answer']],
];

export default function AiPromptsSettingsPanel() {
  const [saved, setSaved] = useState({});
  const [drafts, setDrafts] = useState({});
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState('');
  const input = useRef(null);
  const [id, title, fields] = templates[index];
  const Icon = icons[id];
  const key = 'prompt.' + id;
  const value = drafts[key] ?? saved[key]?.value ?? '';

  const tokens = variables(value);
  const missing = fields.filter(field => !(field === 'title' && id === 'quiz_generation') && !tokens.includes('{' + field + '}'));

  useEffect(() => {
    let active = true;
    adminService.getCategorySettings('AI_PROMPTS')
      .then(result => { if (active) setSaved(result); })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  function resetStatus() {
    setError('');
    setMessage('');
    setPreview('');
  }

  function change(next) {
    resetStatus();
    setDrafts(prev => ({ ...prev, [key]: next }));
  }

  function editText(next) {
    if (variables(next).join() !== tokens.join()) {
      setError('Variables are locked. Edit the surrounding text or use Insert for missing variables.');
      return;
    }
    change(next);
  }

  function insert(field) {
    const { selectionStart, selectionEnd } = input.current;
    const token = '{' + field + '}';
    if (tokens.includes(token)) {
      input.current.focus();
      input.current.setSelectionRange(value.indexOf(token), value.indexOf(token) + token.length);
      return;
    }
    const next = value.slice(0, selectionStart) + token + value.slice(selectionEnd);
    if (variables(next).length !== tokens.length + 1) {
      setError('Place the cursor outside a locked variable.');
      return;
    }
    change(next);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(selectionStart + token.length, selectionStart + token.length);
    });
  }

  async function action(save) {
    setBusy(true);
    resetStatus();
    try {
      if (save) {
        const result = await adminService.updateCategorySettings('AI_PROMPTS', { [key]: value.trim() });
        if (result[key]?.value !== value.trim()) throw new Error('The server did not confirm this prompt.');
        setSaved(result);
        setDrafts(prev => ({ ...prev, [key]: undefined }));
        setMessage('Prompt saved to the database.');
      } else {
        const result = await adminService.testPromptSettings({ promptKey: key, promptText: value });
        setPreview(result.previewPrompt);
      }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <section className="as-section ai-routing prompt-settings" data-dirty={Object.entries(drafts).some(([k,v]) => v != null && v !== saved[k]?.value)}>
    <div className="ar-workspace">
      <nav className="ar-list" aria-label="Prompt templates">
        <h2><LayoutTemplate size={19} aria-hidden="true"/> Templates</h2>
        {templates.map(([name, label], i) => {
          const TemplateIcon = icons[name];
          const k = 'prompt.' + name;
          const dirty = drafts[k] != null && drafts[k] !== saved[k]?.value;
          return <button type="button" disabled={busy} key={k} aria-pressed={index === i}
            onClick={() => { setIndex(i); resetStatus(); }}><span className={"template-mark mark-" + name}><TemplateIcon size={17} aria-hidden="true"/></span>{label}{dirty && ' •'}</button>;
        })}
      </nav>
      <div className="ar-editor">
        <div className="ar-line"><h2><Icon size={19} aria-hidden="true"/> {title}</h2>{saved[key]?.updatedAt && <small>Last saved {String(saved[key].updatedAt).replace('T', ' ').slice(0, 16)}</small>}</div>
        {id === 'grading' && <small>Reference rubric. Multiple-choice tests are scored using the answer key.</small>}
        {id === 'quiz_generation' && <small>Include the questions array and option format required by the quiz parser.</small>}
        {id === 'moderation' && <small>Request JSON with relevance_score, ai_reasoning and recommendation.</small>}
        {fields.length > 0 && <div className="prompt-variables">
          <small>Variables are locked. Select one to locate it or insert it if missing.</small>
          {fields.map(field => <button type="button" disabled={busy || !saved[key]} key={field} onClick={() => insert(field)}>{'{' + field + '}'}</button>)}
        </div>}
        {missing.length > 0 && saved[key] && <p className="error-message ar-error">Insert required variables before saving · {missing.join(', ')}</p>}
        <label htmlFor="prompt-template">Prompt text</label>
        <textarea id="prompt-template" ref={input} spellCheck={false} aria-label="Prompt template" className="ar-prompt" value={value}
          disabled={busy || !saved[key]} onChange={e => editText(e.target.value)} />
        {!busy && !saved[key] && <p className="error-message ar-error">Template missing from SYSTEM_CONFIG.</p>}
        <div className="ar-line prompt-actions">
          <button type="button" disabled={busy || value === saved[key]?.value} onClick={() => change(saved[key]?.value || '')}><RotateCcw size={14}/> Discard changes</button>
          <button type="button" disabled={busy || missing.length > 0 || !value.trim()} onClick={() => action(false)}><Eye size={14}/> Preview</button>
          <button type="button" className="ar-publish" disabled={busy || missing.length > 0 || !value.trim() || value === saved[key]?.value} onClick={() => action(true)}><Save size={14}/> Save prompt</button>
        </div>
        {error && <p className="error-message ar-error" role="alert">{error}</p>}
        {message && <p role="status" className="ar-ok">{message}</p>}
        {preview && <section><h3>Preview with sample data</h3><pre>{preview}</pre></section>}
      </div>
    </div>
  </section>;
}
