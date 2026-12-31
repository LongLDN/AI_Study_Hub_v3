import { API_ORIGIN as API_BASE_URL } from '../config/api';
const REQUEST_TIMEOUT_MS = 115000;

function readStoredUserId() {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const userId = Number(user.userId || user.id);
    if (Number.isFinite(userId) && userId > 0) return userId;
  } catch {
    // Ignore malformed localStorage and fall back below.
  }

  throw new Error('Authentication required: no current user was found.');
}

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), path === '/api/chat/ask' ? REQUEST_TIMEOUT_MS : 15000);

  try {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      },
      ...options,
      signal: controller.signal
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.message || payload?.detail || `Request failed with status ${response.status}`;
      throw new Error(message);
    }

    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The AI service did not respond in time. Check that Spring Boot, Python AI, and SQL Server are running.');
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function getDefaultAiUserId() {
  return readStoredUserId();
}

export function askAiChat({ sessionId, message, subjectIds = [], documentIds, topK = 3 }) {
  return requestJson('/api/chat/ask', {
    method: 'POST',
    body: JSON.stringify({
      sessionId: sessionId || null,
      subjectId: subjectIds[0] ?? null,
      subjectIds,
      documentIds: documentIds || [],
      message,
      topK
    })
  });
}

export async function streamAiChat(input, signal, onEvent) {
  // Let a discarded StrictMode mount cancel before it creates a session.
  await Promise.resolve();
  signal.throwIfAborted();
  const path = '/api/chat/stream/' + crypto.randomUUID();
  const controller = new AbortController();
  const cancel = () => {
    controller.abort();
    requestJson(path, { method: 'DELETE', keepalive: true }).catch(() => {});
  };
  const timer = window.setTimeout(cancel, REQUEST_TIMEOUT_MS);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch(API_BASE_URL + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + localStorage.getItem('token')
      },
      body: JSON.stringify(input),
      signal: controller.signal
    });
    if (!response.ok) {
      throw Object.assign(new Error('Could not start AI chat.'), { status: response.status });
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (buffer + value).split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.result) return event.result;
        onEvent(event);
      }
    }
    throw new Error('The response was interrupted. Please try again.');
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export function listAiChatSessions() {
  return requestJson('/api/chat/sessions');
}

export function listAiChatMessages(sessionId) {
  return requestJson(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`);
}

export function deleteAiChatSession(sessionOrId) {
  const isSessionObject = typeof sessionOrId === 'object' && sessionOrId !== null;
  const sessionId = isSessionObject ? (sessionOrId.sessionId || sessionOrId.id) : sessionOrId;

  return requestJson(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    body: JSON.stringify({
      sessionId,
      sessionTitle: isSessionObject ? (sessionOrId.sessionTitle || sessionOrId.title || '') : '',
      deletedAt: new Date().toISOString()
    })
  });
}
