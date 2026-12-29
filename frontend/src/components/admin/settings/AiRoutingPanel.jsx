import { useConfirm } from '../../common/ConfirmModal';
import { useEffect, useRef, useState } from 'react';
import { Braces, Plus, Save, Trash2, Zap, Download, Upload, SlidersHorizontal, ChevronDown } from 'lucide-react';
import AiProviderIcon from '../../common/AiProviderIcon';
import { aiProviders } from '../../../utils/aiProviders';
import { adminService } from '../../../services/adminService';
import {
  pretty, newModel, readModel, connectionHeader, parseConnection, requestTemplate,
  mergeRequest, needsInteractionMapping, validateHeaders, scope, findSecret,
} from './modelEditor';
import './AiRoutingPanel.css';

const title = model => model.name || model.modelID || 'Untitled model';
const automaticLogo = ({ icon, ...config }) => config;
const clean = config => ({ config: config && automaticLogo(config), mode: 'fields', key: '', dirty: false });

function checkCatalog(data) {
  if (!Array.isArray(data?.models)) throw new Error('Could not load model settings.');
  for (const item of data.models) {
    const config = item?.config;
    if (!item?.ref || typeof config?.request?.path !== 'string' || !config.request.body ||
        typeof config.response?.text !== 'string' || typeof config.baseURL !== 'string') {
      throw new Error('The server returned an incomplete model configuration. Reload AI Models to check the saved version.');
    }
  }
}

export default function AiRoutingPanel() {
  const ask = useConfirm();
  const [saved, setSaved] = useState(null);
  const [routes, setRoutes] = useState({});
  const [active, setActive] = useState('');
  const [drafts, setDrafts] = useState({});
  const activeTest = useRef(null);
  const [testSeconds, setTestSeconds] = useState(null);
  const [busy, setBusy] = useState('Loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const items = saved?.models || [];
  const refs = [...new Set([...items.map(item => item.ref), ...Object.keys(drafts)])];
  const ref = active || saved?.defaultModel || refs[0];
  const original = items.find(item => item.ref === ref);
  const draft = drafts[ref] || clean(original?.config);
  const { config: model, mode, key, headerText, headerError, requestText, testPrompt = '' } = draft;
  const json = mode === 'json';
  const secretInfo = findSecret(model);
  const matchingSaved = secretInfo && items.some(item => item.hasKey && scope(item.config) === scope(model));
  const dirty = Object.values(drafts).some(item => item.dirty);

  useEffect(() => {
    let mounted = true;
    adminService.getAiModels().then(data => {
      checkCatalog(data);
      if (mounted) setSaved(data);
    }).catch(e => { if (mounted) setError(e.message); })
      .finally(() => { if (mounted) setBusy(''); });
    return () => {
      mounted = false;
      activeTest.current?.abort();
      activeTest.current = null;
    };
  }, []);

  useEffect(() => {
    if (!saved) return;
    let current = true;
    setRoutes({});
    adminService.getAiTasks().then(data => {
      if (current && data?.revision === saved.revision) setRoutes(data.routes || {});
    }).catch(() => { /* The default model is available even if task details are unavailable. */ });
    return () => { current = false; };
  }, [saved]);

  function assignment(id) {
    const primary = Object.entries(routes).filter(([, route]) => route[0] === id).map(([task]) => task);
    if (id === saved.defaultModel || primary.length) {
      return <span className="ar-assignment ar-active" title={primary.join(', ') || 'Default'}>Active</span>;
    }
    if (Object.values(routes).some(route => route.slice(1).includes(id))) {
      return <span className="ar-assignment">Fallback</span>;
    }
    return null;
  }

  function clear() {
    activeTest.current?.abort();
    activeTest.current = null;
    setTestSeconds(null);
    setError('');
    setNotice('');
  }
  async function run(name, fn) {
    clear();
    setBusy(name);
    try { await fn(); }
    catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  function patch(changes, edited = true) {
    clear();
    setDrafts(prev => ({ ...prev, [ref]: { ...draft, dirty: edited || draft.dirty, ...changes } }));
  }

  function updateConnection(changes, raw) {
    const { headers, ...fields } = { ...connectionHeader(model), ...changes };
    const config = { ...model, ...fields, request: { ...model.request, headers } };
    if (!config.name) delete config.name;
    patch({
      config, headerText: raw, headerError: '',
      key: draft.keyScope === scope(config) ? key : '',
    });
  }

  function editHeader(text) {
    try { updateConnection(parseConnection(text), text); }
    catch (e) { patch({ headerText: text, headerError: e.message }); }
  }

  function editHttpHeaders(rows) {
    const headers = Object.fromEntries(rows);
    try {
      if (Object.keys(headers).length !== rows.length) throw new Error('Use unique HTTP header names.');
      validateHeaders(headers);
      updateConnection({ headers });
    } catch (e) { setError(e.message); }
  }

  function add() {
    const slug = crypto.randomUUID().slice(0, 8);
    const id = 'api-' + slug + '/main';
    const config = newModel('api-' + slug);
    setDrafts(prev => ({ ...prev, [id]: { ...clean(config), dirty: true } }));
    setActive(id);
    clear();
  }

  function discard() {
    setDrafts(prev => { const next = { ...prev }; delete next[ref]; return next; });
    if (!original) setActive('');
    clear();
  }

  function payload(withKey = false) {
    if (headerError) throw new Error(headerError);
    const config = mergeRequest(model, requestText);
    const data = { revision: saved.revision, ref, json: pretty(config) };
    if (withKey && findSecret(config) && key && draft.keyScope === scope(config)) data.key = key;
    return data;
  }

  async function testCurrent() {
    clear();
    const controller = new AbortController();
    activeTest.current = controller;
    const start = performance.now();
    const elapsed = () => (performance.now() - start) / 1000;
    setTestSeconds(0);
    const timer = setInterval(() => {
      if (activeTest.current === controller) setTestSeconds(Math.floor(elapsed()));
    }, 1000);
    let timeout;
    let limit = 20;
    try {
      const data = payload(true);
      if (JSON.parse(data.json).request.path.endsWith('/interactions')) limit = 55;
      timeout = setTimeout(() => controller.abort(), limit * 1000);
      const result = await adminService.testAiModel({
        ...data, testPrompt: testPrompt.trim() || undefined,
      }, controller.signal);
      if (activeTest.current !== controller) return;
      setNotice('Connected in ' + result.latencyMs + ' ms' + (result.reportedModelID ? ' · ' + result.reportedModelID : ''));
    } catch (e) {
      if (activeTest.current !== controller) return;
      const message = controller.signal.aborted ? 'No reply from the server within ' + limit + ' seconds.' : e.message;
      setError('Test failed after ' + elapsed().toFixed(1) + 's. ' + message);
    } finally {
      clearInterval(timer);
      clearTimeout(timeout);
      if (activeTest.current === controller) {
        activeTest.current = null;
        setTestSeconds(null);
      }
    }
  }

  async function save() {
    const result = await adminService.saveAiModel(payload(true));
    checkCatalog(result);
    const item = result.models.find(entry => entry.ref === ref);
    if (!item) throw new Error('The server did not confirm the model.');
    setSaved(result);
    setActive(ref);
    setDrafts(prev => ({ ...prev, [ref]: { ...clean(item.config), mode, testPrompt } }));
    setNotice('Model saved to the database.');
  }

  async function remove() {
    if (!original) return discard();
    if (!await ask({
      title: 'Delete model?', confirmLabel: 'Delete', danger: true,
      message: 'Delete this model? Routes will use the next fallback or the default model.',
    })) return;
    const result = await adminService.deleteAiModel({ ref, revision: saved.revision });
    checkCatalog(result);
    setSaved(result);
    discard();
    setActive(result.defaultModel);
    setNotice('Model deleted.');
  }

  async function exportModel() {
    const data = payload();
    await adminService.validateAiModel(data);
    const url = URL.createObjectURL(new Blob([data.json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = ref.replace('/', '-') + '.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function replaceDraft(source) {
    if (draft.dirty && !await ask({
      title: 'Replace draft?', confirmLabel: 'Replace', danger: true,
      message: 'Replace the draft for this model?',
    })) return;
    const text = await source();
    const config = readModel(text);
    await adminService.validateAiModel({ revision: saved.revision, ref, json: text });
    setDrafts(prev => ({ ...prev, [ref]: { ...clean(config), mode: 'json', testPrompt, dirty: true } }));
    setNotice('Loaded as a draft for this model. Review it before saving.');
  }

  const httpHeaders = Object.entries(model?.request?.headers ?? {});
  const keyField = headerError
    ? <small className="error-message ar-error" role="alert">{headerError}</small>
    : secretInfo ? <label>API key
      <input type="password" autoComplete="new-password" aria-label="API key"
        className={matchingSaved ? 'ar-saved-key' : undefined}
        placeholder={matchingSaved ? '********' : 'Enter API key'}
        value={key} onChange={e => patch({ key: e.target.value, keyScope: scope(model) })}/>
      <small>{matchingSaved && !key && <strong className="ar-ok">Saved · </strong>}{secretInfo.header} · {'{secret:' + secretInfo.name + '}'}</small>
    </label> : <small>Use {'{secret:name}'} in an HTTP header value to add an API key. Only local endpoints can omit it.</small>;
  const testButton = testSeconds === null
    ? <button type="button" onClick={testCurrent}><Zap size={14}/> Test model</button>
    : <button type="button" onClick={clear}>Stop waiting · {testSeconds}s</button>;
  const status = (busy || notice || error) && <div className={'ar-status ' + (error ? 'ar-error' : '')}
    role={error ? 'alert' : 'status'}>{busy ? busy + '…' : error || notice}</div>;

  return <section className="as-section ai-routing ai-models" data-dirty={dirty}>
    {!saved && status}
    {saved && <fieldset disabled={!!busy}>
      <div className="ar-workspace">
        <nav aria-label="Models" className="ar-list">
          <div className="ar-line"><h2>Models</h2><small>{refs.length}</small></div>
          <button type="button" className="ar-add" onClick={add}><Plus size={16}/> Add model</button>
          {refs.map(id => {
            const pending = drafts[id];
            const entry = pending?.config || automaticLogo(items.find(item => item.ref === id).config);
            const badge = assignment(id);
            const labels = [entry.selectable === false && 'Hidden', saved.defaultModel === id && 'Default']
              .filter(Boolean).join(' · ');
            return <button type="button" key={id} aria-pressed={ref === id} onClick={() => { setActive(id); clear(); }}>
              <AiProviderIcon model={entry} />
              <span><b>{title(entry)}{drafts[id]?.dirty && ' •'}</b><small>{entry.provider}</small>
                {(badge || labels) && <small className="ar-model-status">{badge}{labels}</small>}
              </span>
            </button>;
          })}
        </nav>
        {model ? <div className="ar-editor">
          <div className="ar-line ar-model-title">
            <h2><AiProviderIcon model={model} />Model configuration</h2>
            <button type="button" aria-label="Remove model" title="Remove model" disabled={!!original && items.length === 1}
              onClick={() => run('Removing', remove)}><Trash2 size={15}/></button>
          </div>
          <div className="ar-connection">
            <div className="ar-pane ar-headers">
              <div className="model-modes" role="group" aria-label="Connection editor">
                <button type="button" aria-pressed={!json} disabled={!!headerError}
                  onClick={() => patch({ mode: 'fields', headerText: undefined }, false)}>
                  <SlidersHorizontal size={15}/> Fields
                </button>
                <button type="button" aria-pressed={json} onClick={() => patch({ mode: 'json' }, false)}>
                  <Braces size={15}/> Header JSON
                </button>
              </div>
              {json ? <textarea aria-label="Header JSON" spellCheck={false} rows={13}
                aria-invalid={!!headerError} value={headerText ?? pretty(connectionHeader(model))}
                onChange={e => editHeader(e.target.value)} /> : <>
                <div className="ar-inputs">
                  <label>Display name<input value={model.name || ''} placeholder={model.modelID}
                    onChange={e => updateConnection({ name: e.target.value })} /></label>
                  <label>Provider<input list="ai-provider-names" value={model.provider}
                    onChange={e => updateConnection({ provider: e.target.value })} /></label>
                  <datalist id="ai-provider-names">
                    {aiProviders.map(provider => <option key={provider.id} value={provider.name} />)}
                  </datalist>
                  <label className="ar-span-full">Model ID<input value={model.modelID} placeholder="vendor/model"
                    onChange={e => updateConnection({ modelID: e.target.value })} /></label>
                  <label className="ar-span-full">Base URL<input placeholder="https://api.example.com/v1" value={model.baseURL}
                    onChange={e => updateConnection({ baseURL: e.target.value })} /></label>
                </div>
                <label className="ar-check"><input type="checkbox" checked={model.selectable !== false}
                  onChange={e => updateConnection({ selectable: e.target.checked })} /> Show in AI Tutor</label>
                <div className="ar-line">
                  <h3>HTTP headers</h3>
                  <button type="button" disabled={httpHeaders.some(([name]) => !name)}
                    onClick={() => editHttpHeaders([...httpHeaders, ['', '']])}><Plus size={14}/> Add header</button>
                </div>
                {httpHeaders.map(([name, value], index) => {
                  const replace = pair => editHttpHeaders(httpHeaders.map((row, i) => i === index ? pair : row));
                  return <div className="ar-header-row" key={index}>
                    <label>Header name<input value={name} autoComplete="off" spellCheck={false}
                      onChange={e => replace([e.target.value, value])}/></label>
                    <label>Value or template<input value={value} autoComplete="off" spellCheck={false}
                      placeholder="{secret:name}" onChange={e => replace([name, e.target.value])}/></label>
                    <button type="button" aria-label={'Remove header ' + (name || index + 1)}
                      onClick={() => editHttpHeaders(httpHeaders.filter((_, i) => i !== index))}>
                      <Trash2 size={15}/>
                    </button>
                  </div>;
                })}
              </>}
              {keyField}
            </div>
            <div className="ar-pane ar-request">
              <label className="ar-request-body">Request JSON
                <textarea aria-label="Request JSON" spellCheck={false} rows={13}
                  value={requestText ?? requestTemplate(model)}
                  onChange={e => patch({ requestText: e.target.value })} />
              </label>
              <small>Use {'{{prompt}}'} for the test or task prompt. Set the answer format in AI Prompts.</small>
              <label>Test prompt
                <textarea rows={3} maxLength={4000} value={testPrompt} aria-label="Test prompt"
                  placeholder="Leave blank to use the default connection test prompt"
                  onChange={e => patch({ testPrompt: e.target.value }, false)} />
                <small>Only sent by Test model. This prompt is not saved or exported.</small>
              </label>
            </div>
          </div>
          {status}
          <div className="ar-line ar-actions">
            <small>Testing is optional and may incur charges. Gemini tests retry once on HTTP 503 if time allows.</small>
            <button type="button" onClick={() => run('Checking', async () => {
              await adminService.validateAiModel(payload()); setNotice('This model configuration is valid.');
            })}>Validate</button>
            {testButton}
            <button type="button" className="ar-publish" disabled={!draft.dirty && !needsInteractionMapping(model)} onClick={() => run('Saving', save)}><Save size={14}/> Save model</button>
          </div>
          <details className="ar-templates" key={'io-' + ref}>
            <summary><Download size={16}/> Import &amp; export JSON <ChevronDown size={16}/></summary>
            <div className="ar-line">
              <small>Config revision #{saved.revision} · single active row in AI_PROVIDER_CONFIG</small>
              <label className="ar-upload"><Upload size={14}/> Import JSON<input type="file" accept=".json,application/json" onChange={e => {
                const file = e.target.files[0]; e.target.value = '';
                if (file) run('Importing', () => replaceDraft(() => {
                  if (file.size > 131072) throw new Error('File exceeds 128 KiB.');
                  return file.text();
                }));
              }}/></label>
              <button type="button" onClick={() => run('Exporting', exportModel)}><Download size={14}/> Export JSON</button>
              <button type="button" disabled={!draft.dirty} onClick={discard}>Discard draft</button>
            </div>
          </details>
        </div> : <div className="ar-editor ar-empty">
          <h2>No models configured</h2>
          <p>Add a model to enter its settings or import JSON.</p>
          {status}</div>}
      </div>
    </fieldset>}
  </section>;
}
