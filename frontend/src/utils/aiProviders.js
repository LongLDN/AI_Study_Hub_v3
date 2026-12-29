// UI metadata only. Protocol compatibility does not identify the provider.
export const aiProviders = [
  { id: 'openai', name: 'OpenAI', aliases: ['ChatGPT', 'OpenAI API'], hosts: ['api.openai.com'], family: /^(?:gpt|chatgpt|o1|o3|o4)(?:[./:_ -]|\d|$)/i },
  { id: 'gemini', name: 'Google Gemini', aliases: ['Gemini', 'Google AI Studio', 'Google AI', 'Gemini API'], hosts: ['generativelanguage.googleapis.com'], family: /^(?:gemini|gemma)(?:[./:_ -]|\d|$)/i },
  { id: 'google', name: 'Google' },
  { id: 'anthropic', name: 'Anthropic', aliases: ['Anthropic API'], hosts: ['api.anthropic.com'] },
  { id: 'claude', name: 'Claude', aliases: ['Anthropic Claude'], family: /^(?:claude)(?:[./:_ -]|\d|$)/i },
  { id: 'deepseek', name: 'DeepSeek', aliases: ['DeepSeek AI'], hosts: ['deepseek.com'], family: /^(?:deepseek)(?:[./:_ -]|\d|$)/i },
  { id: 'xai', name: 'xAI', aliases: ['Grok', 'xAI Grok'], hosts: ['x.ai'], family: /^(?:grok)(?:[./:_ -]|\d|$)/i },
  { id: 'meta', name: 'Meta', aliases: ['Llama', 'Meta AI', 'Meta Llama'], hosts: ['llama.com'], family: /^(?:llama|meta-llama)(?:[./:_ -]|\d|$)/i },
  { id: 'mistral', name: 'Mistral AI', aliases: ['Mistral', 'La Plateforme'], hosts: ['mistral.ai'], family: /^(?:mistral|mixtral|codestral|ministral)(?:[./:_ -]|\d|$)/i },
  { id: 'qwen', name: 'Alibaba Qwen', aliases: ['Alibaba Cloud', 'Alibaba', 'Qwen', 'DashScope', 'Tongyi Qianwen'], hosts: ['dashscope.aliyuncs.com', 'dashscope-intl.aliyuncs.com', 'dashscope-us.aliyuncs.com', 'qwen.ai'], family: /^(?:qwen)(?:[./:_ -]|\d|$)/i },
  { id: 'cohere', name: 'Cohere', hosts: ['cohere.ai', 'cohere.com'], family: /^(?:command-r)(?:[./:_ -]|\d|$)/i },
  { id: 'perplexity', name: 'Perplexity', aliases: ['Perplexity AI'], hosts: ['perplexity.ai'], family: /^(?:sonar)(?:[./:_ -]|\d|$)/i },
  { id: 'moonshot', name: 'Moonshot AI', aliases: ['Moonshot'], hosts: ['moonshot.ai', 'moonshot.cn'] },
  { id: 'kimi', name: 'Kimi', aliases: ['Moonshot Kimi'], hosts: ['kimi.com'], family: /^(?:kimi)(?:[./:_ -]|\d|$)/i },
  { id: 'zai', name: 'Z.ai', aliases: ['GLM', 'ChatGLM'], hosts: ['z.ai'], family: /^(?:glm|chatglm)(?:[./:_ -]|\d|$)/i },
  { id: 'zhipu', name: 'Zhipu AI', aliases: ['Zhipu', 'BigModel'], hosts: ['bigmodel.cn'] },
  { id: 'minimax', name: 'MiniMax', hosts: ['minimax.io', 'minimaxi.com', 'minimax.chat'], family: /^(?:minimax)(?:[./:_ -]|\d|$)/i },
  { id: 'doubao', name: 'ByteDance Doubao', aliases: ['Doubao', 'ByteDance', 'Volcengine'], hosts: ['volces.com'], family: /^(?:doubao)(?:[./:_ -]|\d|$)/i },
  { id: 'hunyuan', name: 'Tencent Hunyuan', aliases: ['Tencent', 'Hunyuan'], hosts: ['hunyuan.tencentcloudapi.com', 'hunyuan.cloud.tencent.com'], family: /^(?:hunyuan)(?:[./:_ -]|\d|$)/i },
  { id: 'baidu', name: 'Baidu', aliases: ['Baidu ERNIE', 'ERNIE', 'Qianfan'], hosts: ['qianfan.baidubce.com'], family: /^(?:ernie)(?:[./:_ -]|\d|$)/i },
  { id: 'ai21', name: 'AI21 Labs', aliases: ['AI21'], hosts: ['ai21.com'], family: /^(?:jamba)(?:[./:_ -]|\d|$)/i },
  { id: 'openrouter', name: 'OpenRouter', hosts: ['openrouter.ai'] },
  { id: 'groq', name: 'Groq', aliases: ['GroqCloud'], hosts: ['groq.com'] },
  { id: 'together', name: 'Together AI', aliases: ['Together'], hosts: ['together.xyz', 'together.ai'] },
  { id: 'fireworks', name: 'Fireworks AI', aliases: ['Fireworks'], hosts: ['fireworks.ai'] },
  { id: 'huggingface', name: 'Hugging Face', aliases: ['HF', 'Hugging Face Inference'], hosts: ['huggingface.co', 'huggingface.cloud'] },
  { id: 'nvidia', name: 'NVIDIA', aliases: ['NVIDIA NIM', 'NIM'], hosts: ['api.nvidia.com'] },
  { id: 'azure', name: 'Microsoft Azure', aliases: ['Azure', 'Azure AI', 'Azure OpenAI', 'Microsoft Azure OpenAI', 'Azure AI Foundry', 'Microsoft Foundry'], hosts: ['openai.azure.com', 'services.ai.azure.com', 'models.ai.azure.com', 'inference.ai.azure.com'] },
  { id: 'vertexai', name: 'Google Vertex AI', aliases: ['Vertex', 'Vertex AI', 'Google Cloud Vertex AI'], hosts: ['aiplatform.googleapis.com'] },
  { id: 'bedrock', name: 'Amazon Bedrock', aliases: ['AWS', 'AWS Bedrock', 'Amazon Web Services', 'Bedrock'], hosts: ['bedrock.amazonaws.com'] },
  { id: 'cloudflare', name: 'Cloudflare', aliases: ['Cloudflare Workers AI', 'Workers AI', 'Cloudflare AI'], hosts: ['api.cloudflare.com', 'gateway.ai.cloudflare.com'] },
  { id: 'cerebras', name: 'Cerebras', aliases: ['Cerebras AI'], hosts: ['cerebras.ai'] },
  { id: 'sambanova', name: 'SambaNova', aliases: ['SambaNova Cloud'], hosts: ['sambanova.ai'] },
  { id: 'siliconcloud', name: 'SiliconFlow', aliases: ['SiliconCloud'], hosts: ['siliconflow.cn', 'siliconflow.com'] },
  { id: 'github', name: 'GitHub Models', aliases: ['GitHub', 'GitHub Copilot'], hosts: ['models.github.ai', 'models.inference.ai.azure.com'] },
  { id: 'vercel', name: 'Vercel AI Gateway', aliases: ['Vercel'], hosts: ['ai-gateway.vercel.sh'] },
  { id: 'ollama', name: 'Ollama', aliases: ['Ollama Cloud'], hosts: ['ollama.com'] },
  { id: 'lmstudio', name: 'LM Studio' },
];

const normalize = value => String(value ?? '').toLowerCase().replace(/[\s._-]+/g, '');
const names = new Map();
for (const provider of aiProviders) {
  for (const alias of [provider.id, provider.name, ...(provider.aliases || [])]) {
    names.set(normalize(alias), provider);
  }
}

function byHost(url) {
  if (!url) return;
  let host;
  try {
    host = new URL(url).hostname.replace(/\.$/, '');
  } catch {
    return;
  }
  if (/^bedrock-runtime\.[\w-]+\.amazonaws\.com$/.test(host)) return names.get('bedrock');
  if (/^[\w-]+-aiplatform\.googleapis\.com$/.test(host)) return names.get('vertexai');
  if (host === 'models.inference.ai.azure.com') return names.get('github');
  return aiProviders.find(item => item.hosts?.some(domain => host === domain || host.endsWith('.' + domain)));
}

function byModelName(value) {
  const parts = String(value ?? '').trim().split('/');
  const name = parts.pop().trim();
  return aiProviders.find(item => item.family?.test(name))
    || names.get(normalize(name))
    || names.get(normalize(parts.pop()));
}

export function resolveAiProvider(model) {
  return byModelName(model?.name)
    || byModelName(model?.modelID)
    || names.get(normalize(model?.provider))
    || aiProviders.find(item => item.id === model?.icon)
    || byHost(model?.baseURL);
}
