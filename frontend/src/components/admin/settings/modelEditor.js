export const pretty = value => JSON.stringify(value, null, 2);

const SECRET_RE = /\{secret:([a-z][a-z0-9_-]{0,62}(?:\/[a-z][a-z0-9_-]{0,62})?)\}/;

// These paths extract the assistant text. The prompt determines its content and format.
const chatText = 'choices[0].message.content';
const interactionText = 'steps[*].content[*].text';
function textPath(path) {
  if (path.endsWith('/interactions')) return interactionText;
  if (path.endsWith(':generateContent')) return 'candidates[0].content.parts[*].text';
  if (path.endsWith('/chat/completions')) return chatText;
  if (path.endsWith('/messages')) return 'content[*].text';
  if (path.endsWith('/responses')) return 'output[*].content[*].text';
}

export function newModel(secretName = 'custom-api') {
  return {
    provider: 'Custom API',
    protocol: 'custom-json',
    baseURL: '',
    name: 'New model',
    modelID: '',
    selectable: true,
    request: {
      method: 'POST',
      path: '/chat/completions',
      headers: {
        Authorization: `Bearer {secret:${secretName}}`,
      },
      body: {
        model: '{{model}}',
        messages: [{ role: 'user', content: '{{prompt}}' }],
      },
    },
    response: { text: chatText },
  };
}

export function findSecret(config) {
  const headers = config?.request?.headers;
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) return null;
  for (const [header, value] of Object.entries(headers)) {
    if (typeof value !== 'string') continue;
    const match = SECRET_RE.exec(value);
    if (match) return { name: match[1], header, value };
  }
  return null;
}

export const scope = config => {
  if (!config) return '';
  const secret = findSecret(config);
  return JSON.stringify([
    config.protocol,
    (config.baseURL || '').replace(/\/+$/, ''),
    secret?.name || '',
    secret?.header?.toLowerCase() || '',
    secret?.value || '',
  ]);
};

const properties = new Set([
  'provider', 'protocol', 'baseURL', 'modelID', 'name', 'selectable',
  'icon', 'systemPrompt', 'request', 'response',
]);

export function readModel(text, silent = false) {
  try {
    const item = JSON.parse(text);
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Enter a single model object. Keep API keys in the separate key field.');
    }
    if ('auth' in item) {
      throw new Error('Remove auth and use request.headers with {secret:<name>}.');
    }
    if (Object.keys(item).some(key => !properties.has(key))) {
      throw new Error('Enter a single model object. Keep API keys in the separate key field.');
    }
    if (!('protocol' in item)) item.protocol = 'custom-json';
    if (item.protocol !== 'custom-json') throw new Error('Use a JSON template with request and response.');
    for (const field of ['provider', 'baseURL', 'modelID']) {
      if (typeof item[field] !== 'string') throw new Error('Missing or invalid ' + field);
    }
    for (const field of ['name', 'systemPrompt', 'icon']) {
      if (field in item && typeof item[field] !== 'string') throw new Error('Invalid ' + field);
    }
    if ('selectable' in item && typeof item.selectable !== 'boolean') {
      throw new Error('selectable must be true or false.');
    }
    if (typeof item.request?.path !== 'string' || !item.request.body) {
      throw new Error('Set path and body in Request JSON.');
    }
    if (typeof item.response?.text !== 'string') {
      throw new Error('The imported model must include a response.text path.');
    }
    return item;
  } catch (e) {
    if (silent) return null;
    throw e;
  }
}

// Header and Fields edit the same connection. Only HTTP headers belong in request.headers.
export function connectionHeader(model) {
  const { name, provider, modelID, baseURL, selectable = true, request } = model;
  return { name, provider, modelID, baseURL, selectable, headers: request.headers ?? {} };
}

export function requestTemplate(model) {
  const { headers, ...request } = model.request;
  return pretty(request);
}

function parseObject(text, label) {
  let value;
  try { value = JSON.parse(text); }
  catch { throw new Error('Invalid ' + label + ' JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + ' must be a JSON object.');
  }
  return value;
}

export function validateHeaders(headers) {
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
    throw new Error('Use a JSON object for headers.');
  }
  const names = Object.keys(headers).map(name => name.toLowerCase().replaceAll('_', '-'));
  if (new Set(names).size !== names.length || Object.values(headers).some(value => typeof value !== 'string')) {
    throw new Error('Use unique HTTP header names and string values.');
  }
}

const headerFields = new Set(['name', 'provider', 'modelID', 'baseURL', 'selectable', 'headers']);

export function parseConnection(text) {
  const data = parseObject(text, 'Header');
  if (Object.keys(data).some(key => !headerFields.has(key))) {
    throw new Error('Use name, provider, modelID, baseURL, selectable and headers. Enter the API key separately.');
  }
  const { name, provider = 'Custom API', modelID, baseURL, selectable = true, headers = {} } = data;
  if (typeof baseURL !== 'string' || typeof modelID !== 'string') {
    throw new Error('Include baseURL and modelID as strings in Header JSON.');
  }
  if (typeof provider !== 'string' || (name !== undefined && typeof name !== 'string')) {
    throw new Error('Use strings for provider and name.');
  }
  if (typeof selectable !== 'boolean') throw new Error('selectable must be true or false.');
  validateHeaders(headers);
  return { name: name || undefined, provider, modelID, baseURL, selectable, headers };
}

// Older drafts inherited the previous endpoint's response when switching to /interactions.
const previousDefaults = new Set([
  chatText, 'candidates[0].content.parts[*].text', 'candidates[0].content.parts[0].text',
  'content[*].text', 'output[*].content[*].text', 'outputs[*].text',
]);

export function needsInteractionMapping(model) {
  return textPath(model.request.path) === interactionText && previousDefaults.has(model.response.text);
}

export function mergeRequest(model, text) {
  let request = model.request;
  if (text !== undefined) {
    request = parseObject(text, 'Request');
    if ('headers' in request) throw new Error('Move HTTP headers to the connection on the left.');
    if (model.request.headers) request.headers = model.request.headers;
  }

  const nextPath = typeof request.path === 'string' && textPath(request.path);
  const changed = nextPath && nextPath !== textPath(model.request.path);
  let response = model.response;
  if (nextPath === interactionText && (changed || needsInteractionMapping(model))) {
    response = {
      text: interactionText,
      model: 'model',
      promptTokens: 'usage.total_input_tokens',
      completionTokens: 'usage.total_output_tokens',
      totalTokens: 'usage.total_tokens',
    };
  } else if (changed) {
    response = { text: nextPath };
  }
  return readModel(pretty({ ...model, request, response }));
}
