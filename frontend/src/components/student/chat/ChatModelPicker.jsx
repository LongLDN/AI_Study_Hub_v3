import { useEffect, useState } from 'react';
import AiProviderIcon from '../../common/AiProviderIcon';
import { RefreshCw } from 'lucide-react';
import { listChatModels, saveChatModel } from '../../../services/aiChatService';

export default function ChatModelPicker({ value, onChange, onBusy }) {
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    onBusy(true);
    setPending(true);
    setError('');
    listChatModels().then(data => {
      if (!current) return;
      setCatalog(data);
      onChange(data.selectedModel || '');
    }).catch(() => {
      if (current) setError('Could not load models. Using Auto.');
    }).finally(() => {
      if (current) {
        onBusy(false);
        setPending(false);
      }
    });
    return () => { current = false; };
  }, [reload, onBusy, onChange]);

  async function select(event) {
    const ref = event.target.value;
    onBusy(true);
    setPending(true);
    setError('');
    try {
      await saveChatModel(ref);
      onChange(ref);
    } catch (e) {
      setError(e.message || 'Could not save your model.');
    } finally {
      onBusy(false);
      setPending(false);
    }
  }

  const models = catalog?.models || [];
  const defaultModel = models.find(item => item.id === catalog?.defaultModel);
  return (
    <div style={{ width: '100%', maxWidth: 840, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 9 }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 650,
        color: 'var(--dark-accent, #6934bb)', maxWidth: 'calc(100% - 42px)' }}>
        <AiProviderIcon model={value ? models.find(item => item.id === value) : defaultModel} size={24} /> Model
        <select aria-label="AI model" value={value} disabled={pending} onChange={select}
          style={{ color: 'var(--dark-title, #33284b)', font: 'inherit', background: 'var(--color-surface)',
            padding: '6px 10px', minWidth: 0, maxWidth: 320, border: '1px solid var(--dark-border, #dfd9ed)', borderRadius: 9 }}>
          <option value="">{pending && !catalog ? 'Loading…' : defaultModel ? 'Auto · ' + defaultModel.name : 'Auto'}</option>
          {models.map(model => <option key={model.id} value={model.id}>{model.name} · {model.provider}</option>)}
        </select>
      </label>
      <button type="button" aria-label="Refresh models" title="Refresh models" disabled={pending}
        onClick={() => setReload(n => n + 1)}
        style={{ color: 'var(--dark-muted, #737089)', background: 'none', border: 0, padding: 5, display: 'flex', cursor: 'pointer' }}>
        <RefreshCw size={14} />
      </button>
      {error && <small className="error-message" role="alert">{error}</small>}
    </div>
  );
}
