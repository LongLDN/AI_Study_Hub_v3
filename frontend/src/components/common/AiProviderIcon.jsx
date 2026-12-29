import { Cpu } from 'lucide-react';
import { resolveAiProvider } from '../../utils/aiProviders';
import './AiProviderIcon.css';

const logos = import.meta.glob('../../assets/ai-providers/*.svg', { eager: true, import: 'default', query: '?url' });

export default function AiProviderIcon({ model, size = 32 }) {
  const provider = resolveAiProvider(model);
  const src = provider && logos['../../assets/ai-providers/' + provider.id + '.svg'];
  return (
    <i className="ai-provider-icon" aria-hidden="true" data-provider={provider?.id || 'custom'}
      title={provider?.name || model?.provider || undefined} style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" /> : <Cpu size={Math.round(size * 0.65)} />}
    </i>
  );
}
