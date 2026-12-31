import { useConfirm } from '../../components/common/ConfirmModal';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ChatSidebar from '../../components/student/chat/ChatSidebar';
import ChatMessage from '../../components/student/chat/ChatMessage';
import ChatInput from '../../components/student/chat/ChatInput';
import Modal from '../../components/common/Modal';
import { streamAiChat, deleteAiChatSession, getDefaultAiUserId, listAiChatMessages, listAiChatSessions } from '../../services/aiChatService';
import { documentApi } from '../../services/libraryApi';
import useTutorLibrary, { getCourseSubjectIds, tutorDocument } from '../../components/student/chat/useTutorLibrary';
import { API_BASE_URL } from '../../config/api';

function documentFileUrl(documentId, action) {
  if (!documentId) return '';
  return `${API_BASE_URL}/documents/${documentId}/${action}`;
}

async function fetchDocumentFile(documentId, action) {
  const token = localStorage.getItem('token');
  const response = await fetch(documentFileUrl(documentId, action), {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || `Could not ${action} this document.`);
  }
  return response.blob();
}

function getSourceName(source) {
  return typeof source === 'string'
    ? source
    : source?.documentName || source?.document_name || source?.title || 'Source document';
}

function getSourceExcerpt(source) {
  if (source.quote) return source.quote;
  const text = source.summaryPreview || source.summary_preview || '';
  // Older chat records store the first 240 characters, sometimes mid-word.
  if (text.length !== 240 || /[.!?…]$/.test(text.trimEnd())) return text;
  return (text.replace(/\s+\S*$/, '').trimEnd() || text) + '…';
}

function getSourceDocumentId(source) {
  return source?.documentId || source?.document_id || null;
}

function getSourceSubjectName(source) {
  const code = source?.subjectCode || source?.subject_code || '';
  const name = source?.subjectName || source?.subject_name || '';
  return [code, name].filter(Boolean).join(' - ');
}

function normalizeSourceName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function documentToSource(doc, fallbackSource = {}) {
  return {
    ...fallbackSource,
    documentId: doc.documentId ?? doc.document_id,
    documentName: doc.documentName ?? doc.document_name ?? doc.title,
    title: doc.title,
    subjectId: doc.subjectId ?? doc.subject_id,
    subjectName: doc.subjectName ?? doc.subject_name,
    documentUrl: doc.documentUrl ?? doc.document_url
  };
}

function createPendingAiMessage(id) {
  return {
    id,
    role: 'assistant',
    content: 'Sending your question to AI...',
    sources: [],
    isPending: true
  };
}

function createLoadingHistoryMessage(sessionId) {
  return {
    id: `loading-history-${sessionId}`,
    role: 'assistant',
    content: 'Loading saved chat history...',
    sources: [],
    isPending: true
  };
}

function createEmptyHistoryMessage(sessionId) {
  return {
    id: `empty-history-${sessionId}`,
    role: 'assistant',
    content: 'This chat exists in the backend, but it has no saved messages yet.',
    sources: [],
    isError: true
  };
}


function getBackendSessionId(response) {
  return response?.sessionId ?? response?.session_id ?? null;
}

function readTutorSelection(history) {
  const lastQuestion = history.findLast(message => message.role === 'user');
  try {
    const saved = JSON.parse(lastQuestion?.sourcesJson ?? lastQuestion?.sources_json ?? 'null');
    if (Array.isArray(saved?.documentIds) && Array.isArray(saved?.subjectIds)) return saved;
  } catch {
    // Older conversations store only the session's primary file.
  }
  return null;
}


function parseMessageSources(message) {
  const rawSources = message?.sources || message?.backendSources || message?.backend_sources;
  if (Array.isArray(rawSources)) {
    return rawSources;
  }

  const rawJson = message?.sourcesJson || message?.sources_json;
  if (!rawJson) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getMessageSourceNames(message) {
  return parseMessageSources(message)
    .map(getSourceName)
    .filter(Boolean);
}

function createBackendAiMessage(id, response) {
  const sources = parseMessageSources(response);
  return {
    id,
    role: 'assistant',
    content: response?.answer || 'AI service did not return an answer.',
    sources,
    backendSources: sources,
    usedMockAi: response?.usedMockAi ?? response?.used_mock_ai ?? false
  };
}


function getSelectedDocumentIds(documents = []) {
  return documents
    .map(document => Number(document.documentId ?? document.document_id))
    .filter(Number.isFinite);
}


function createErrorAiMessage(id, error) {
  return {
    id,
    role: 'assistant',
    content: error?.status === 401 ? 'Please sign in again to continue this chat.'
      : error?.status === 403 ? 'You no longer have access to this conversation or document.'
      : 'Could not complete the answer. Please try again.',
    sources: [],
    isError: true
  };
}


function mapBackendSessionToThread(session) {
  const id = session?.sessionId ?? session?.session_id;
  const title = session?.sessionTitle ?? session?.session_title ?? 'New AI Chat';
  const documentId = session?.documentId ?? session?.document_id ?? null;

  return {
    id,
    title,
    documentId,
    topic: 'Saved chat',
    updatedAt: session?.updatedAt || session?.updated_at || session?.createdAt || session?.created_at || ''
  };
}

function mapBackendMessageToMessage(message) {
  const backendSources = message.role === 'user' ? [] : parseMessageSources(message);
  return {
    id: message?.messageId ?? message?.message_id ?? `${message?.session_id || 'session'}-${message?.created_at || Date.now()}`,
    role: message?.role || 'assistant',
    content: message?.content || '',
    sources: backendSources,
    backendSources
  };
}

function StudentAIChatPage() {
  const ask = useConfirm();
  const params = useParams();
  const chatId = params.chatId || params.threadId;
  const location = useLocation();
  const navigate = useNavigate();
  const initialMessage = !chatId ? location.state?.initialMessage : null;
  const initialCourses = !chatId ? location.state?.selectedCourses || [] : [];
  const initialMessageIdRef = useRef(Date.now());
  const handledInitialMessageKeyRef = useRef(null);
  const [historySelection, setHistorySelection] = useState(null);
  const [studyMode, setStudyMode] = useState(location.state?.studyMode || 'general');
  const localThreadMessagesRef = useRef(null);
  const historyLoadRequestIdRef = useRef(0);
  const activeRequest = useRef(null);
  const [busy, setBusy] = useState(false);
  const scrollArea = useRef(null);
  const followBottom = useRef(true);
  const disconnect = useCallback(() => {
    const request = activeRequest.current;
    activeRequest.current = null;
    request?.abort();
    setBusy(false);
  }, []);
  useEffect(() => () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    handledInitialMessageKeyRef.current = null;
  }, []);
  const [messages, setMessages] = useState(() => {
    if (initialMessage) {
      return [{
        id: initialMessageIdRef.current,
        role: 'user',
        content: initialMessage
      }];
    }
    return [];
  });
  const [localThreads, setLocalThreads] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(() => {
    const numericChatId = Number(chatId);
    return Number.isFinite(numericChatId) && numericChatId > 0 ? numericChatId : null;
  });
  const [recentError, setRecentError] = useState('');
  const [selectedCourses, setSelectedCourses] = useState(initialCourses);
  const { libraryCourses, libraryCoursesError, libraryDocuments, selectedSubjectDocuments, catalogReady,
    libraryDocumentsLoading, libraryDocumentsError } = useTutorLibrary(selectedCourses);
  const [selectedDocuments, setSelectedDocuments] = useState(() => !chatId ? location.state?.selectedDocuments || [] : []);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [selectedSource, setSelectedSource] = useState(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState('');
  const [sourcePreviewError, setSourcePreviewError] = useState('');
  const [sourcePreviewLoading, setSourcePreviewLoading] = useState(false);
  const refreshRecentThreads = useCallback(() => {
    listAiChatSessions(getDefaultAiUserId())
      .then(sessions => {
        setRecentError('');
        if (Array.isArray(sessions)) {
          setLocalThreads(sessions.map(mapBackendSessionToThread).filter(thread => thread.id));
        }
      })
      .catch(error => {
        setRecentError(error?.message || 'Cannot load recent chats from backend.');
      });
  }, []);

  const loadSessionMessages = useCallback((sessionId) => {
    const numericSessionId = Number(sessionId);
    if (!Number.isFinite(numericSessionId) || numericSessionId <= 0) return;

    const requestId = historyLoadRequestIdRef.current + 1;
    historyLoadRequestIdRef.current = requestId;
    disconnect();
    followBottom.current = false;
    localThreadMessagesRef.current = null;
    window.scrollTo({ top: 0, left: 0 });
    setHistorySelection(null);
    setActiveSessionId(numericSessionId);
    setSelectedCourses([]);
    setSelectedDocuments([]);
    setHighlightedMessageId(null);
    setSelectedSource(null);
    setMessages([createLoadingHistoryMessage(numericSessionId)]);

    listAiChatMessages(numericSessionId, getDefaultAiUserId())
      .then(history => {
        if (historyLoadRequestIdRef.current !== requestId) return;

        const saved = readTutorSelection(Array.isArray(history) ? history : []);
        setStudyMode(saved?.studyMode || 'general');
        setHistorySelection({ sessionId: numericSessionId, saved });
        const nextMessages = (Array.isArray(history) ? history : [])
          .map(mapBackendMessageToMessage)
          .filter(message => message.content.trim());

        setMessages(nextMessages.length > 0 ? nextMessages : [createEmptyHistoryMessage(numericSessionId)]);
        localThreadMessagesRef.current = nextMessages;
      })
      .catch(error => {
        if (historyLoadRequestIdRef.current !== requestId) return;

        setMessages([{
          id: `load-error-${numericSessionId}`,
          role: 'assistant',
          content: `Could not load this chat history from backend.\n\n${error?.message || 'Please try again.'}`,
          sources: [],
          isError: true
        }]);
      });
  }, [disconnect]);

  useEffect(() => {
    if (followBottom.current && scrollArea.current) {
      scrollArea.current.scrollTop = scrollArea.current.scrollHeight;
    }
  }, [messages]);

  const submit = useCallback(async (input, previous, replacing = null) => {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    historyLoadRequestIdRef.current += 1;
    followBottom.current = true;
    setBusy(true);
    const id = Date.now();
    const before = replacing
      ? previous.slice(0, -1)
      : [...previous, { id, role: 'user', content: input.message }];
    const pending = createPendingAiMessage(id + 1);
    const show = message => {
      if (controller !== activeRequest.current) return;
      const next = [...before, message];
      localThreadMessagesRef.current = next;
      setMessages(next);
    };
    show(pending);
    let partial = '';
    let suggestions = [];
    let sessionId = input.sessionId;
    let saved = false;
    try {
      const response = await streamAiChat(input, controller.signal, event => {
        if (controller !== activeRequest.current) return;
        if (event.sessionId) {
          saved = true;
          sessionId = event.sessionId;
          setActiveSessionId(sessionId);
        }
        if (event.suggestions) suggestions = event.suggestions;
        if (event.delta) {
          partial += event.delta;
          show({ ...pending, content: partial });
        }
      });
      if (controller !== activeRequest.current) return;
      setActiveSessionId(getBackendSessionId(response) || sessionId);
      show({ ...createBackendAiMessage(id + 1, response), suggestions, input, saved: true });
    } catch (error) {
      const stopped = controller.signal.aborted;
      if (replacing && !replacing.isError && !replacing.stopped) {
        show({ ...replacing, notice: stopped ? 'Stopped. Original answer kept.' : 'Retry failed. Original answer kept.' });
      } else {
        const failed = stopped
          ? { ...pending, content: partial || 'Generation stopped.', isPending: false, stopped: true }
          : createErrorAiMessage(id + 1, error);
        show({ ...failed, input, saved });
      }
    } finally {
      if (controller === activeRequest.current) {
        activeRequest.current = null;
        setBusy(false);
        refreshRecentThreads();
      }
    }
  }, [refreshRecentThreads]);

  const startInitialChat = useCallback((text, courses, documents, messageKey, mode) => {
    const message = String(text || '').trim();
    if (!message || handledInitialMessageKeyRef.current === messageKey) return;
    handledInitialMessageKeyRef.current = messageKey;
    disconnect();
    setActiveSessionId(null);
    setSelectedCourses(courses || []);
    setSelectedDocuments(documents || []);
    setSelectedSource(null);
    setStudyMode(mode);
    submit({ sessionId: null, message, studyMode: mode, subjectIds: getCourseSubjectIds(courses),
      documentIds: getSelectedDocumentIds(documents) }, []);
  }, [disconnect, submit]);

  useEffect(() => {
    refreshRecentThreads();
  }, [refreshRecentThreads]);

  // Restore explicit selections once. Older chats only recorded a single session file.
  const savedFileId = localThreads.find(thread => Number(thread.id) === activeSessionId)?.documentId;
  useEffect(() => {
    if (!historySelection || historySelection.sessionId !== activeSessionId || !catalogReady) return;
    if (selectedCourses.length || selectedDocuments.length) {
      setHistorySelection(null);
      return;
    }
    const { saved } = historySelection;
    if (!saved && !savedFileId) return;
    let active = true;
    const fileIds = saved?.documentIds ?? [Number(savedFileId)];
    Promise.all(fileIds.map(async id => {
      const known = libraryDocuments.find(doc => doc.documentId === id);
      if (known) return known;
      const data = await documentApi.getById(id).catch(() => null);
      return tutorDocument(data, getDefaultAiUserId());
    })).then(results => {
      if (!active) return;
      const files = results.filter(Boolean);
      const subjects = new Set([...(saved?.subjectIds || []), ...files.map(file => file.subjectId)]);
      setSelectedDocuments(files);
      setSelectedCourses(libraryCourses.filter(course => course.subjectIds.some(id => subjects.has(id))));
      setHistorySelection(null);
    });
    return () => { active = false; };
  }, [activeSessionId, historySelection, savedFileId, catalogReady, libraryCourses, libraryDocuments, selectedCourses, selectedDocuments]);

  useEffect(() => {
    const documentId = getSourceDocumentId(selectedSource);
    if (!documentId) {
      setSourcePreviewUrl('');
      setSourcePreviewError('');
      setSourcePreviewLoading(false);
      return undefined;
    }

    let objectUrl = '';
    let cancelled = false;
    setSourcePreviewUrl('');
    setSourcePreviewError('');
    setSourcePreviewLoading(true);

    fetchDocumentFile(documentId, 'preview')
      .then(blob => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSourcePreviewUrl(objectUrl);
      })
      .catch(error => {
        if (!cancelled) {
          setSourcePreviewError(error.message || 'Could not load document preview.');
        }
      })
      .finally(() => {
        if (!cancelled) setSourcePreviewLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedSource]);

  useEffect(() => {
    if (!chatId && !initialMessage) {
      navigate('/student/ai-tutor', { replace: true });
    }
  }, [chatId, initialMessage, navigate]);

  useEffect(() => {
    const numericChatId = Number(chatId);
    const nextSessionId = Number.isFinite(numericChatId) && numericChatId > 0 ? numericChatId : null;

    if (nextSessionId) {
      loadSessionMessages(nextSessionId);
    } else if (initialMessage) {
      const initialDocs = location.state?.selectedDocuments || [];
      startInitialChat(initialMessage, initialCourses, initialDocs,
        location.key + ':' + initialMessage, location.state?.studyMode || 'general');
    } else {
      setActiveSessionId(null);
      setMessages([]);
    }
    setHighlightedMessageId(null);
  }, [chatId, initialMessage, loadSessionMessages, location.key, startInitialChat]);

  const citedSources = messages.reduce((acc, msg) => {
    if (msg.sources && msg.sources.length > 0) {
      msg.sources.forEach(src => {
        const sourceKey = getSourceDocumentId(src) || getSourceName(src);
        if (!acc.find(item => (getSourceDocumentId(item.source) || getSourceName(item.source)) === sourceKey)) {
          acc.push({ source: src, messageId: msg.id });
        }
      });
    }
    return acc;
  }, []);
  const courseFolders = new Map();
  for (const item of citedSources) {
    const name = getSourceSubjectName(item.source) || 'Other sources';
    if (!courseFolders.has(name)) courseFolders.set(name, []);
    courseFolders.get(name).push(item);
  }

  const handleSourceClick = (sourceOrItem) => {
    const source = sourceOrItem?.source ? sourceOrItem.source : sourceOrItem;
    const messageId = typeof sourceOrItem === 'string' ? null : sourceOrItem.messageId;
    const sourceName = getSourceName(source);
    const sourceKey = normalizeSourceName(sourceName);
    const resolvedDocument = getSourceDocumentId(source)
      ? null
      : libraryDocuments.find(doc => {
          const names = [
            doc.documentName,
            doc.document_name,
            doc.title,
            doc.name
          ].map(normalizeSourceName);
          return names.includes(sourceKey);
        });

    setSelectedSource(resolvedDocument ? documentToSource(resolvedDocument, typeof source === 'object' ? source : {}) : source);

    if (!messageId) return;

    setHighlightedMessageId(messageId);
    setTimeout(() => {
      setHighlightedMessageId(null);
    }, 3000);
  };

  const handleSourceDownload = async () => {
    const documentId = getSourceDocumentId(selectedSource);
    if (!documentId) return;

    try {
      setSourcePreviewError('');
      const blob = await fetchDocumentFile(documentId, 'download');
      const objectUrl = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = objectUrl;
      link.download = getSourceName(selectedSource);
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setSourcePreviewError(error.message || 'Could not download this document.');
    }
  };

  const handleSendMessage = (text, replacing = null) => {
    const previous = localThreadMessagesRef.current || messages;
    submit({
      message: text,
      studyMode,
      subjectIds: getCourseSubjectIds(selectedCourses),
      documentIds: getSelectedDocumentIds(selectedDocuments),
      ...replacing?.input,
      sessionId: activeSessionId,
      regenerate: Boolean(replacing && activeSessionId && replacing.saved !== false)
    }, previous, replacing);
  };

  const handleAddCourse = (course) => {
    setSelectedCourses(prev => (
      prev.some(item => item.code === course.code) ? prev : [...prev, course]
    ));
  };

  const handleRemoveCourse = (courseCode) => {
    setSelectedCourses(prev => {
      const removedCourse = prev.find(course => course.code === courseCode);
      const nextCourses = prev.filter(course => course.code !== courseCode);
      if (removedCourse) {
        const removedSubjectIds = (Array.isArray(removedCourse.subjectIds) && removedCourse.subjectIds.length
          ? removedCourse.subjectIds
          : [removedCourse.subjectId ?? removedCourse.id]).map(Number);
        setSelectedDocuments(documents => documents.filter(document => (
          !removedSubjectIds.includes(Number(document.subjectId ?? document.subject_id))
        )));
      }
      return nextCourses;
    });
  };

  const handleAddDocument = (document) => {
    const documentId = Number(document.documentId ?? document.document_id);
    if (!Number.isFinite(documentId)) return;
    setSelectedDocuments(prev => (
      prev.some(item => Number(item.documentId ?? item.document_id) === documentId) ? prev : [...prev, document]
    ));
  };

  const handleRemoveDocument = (documentId) => {
    setSelectedDocuments(prev => prev.filter(document => Number(document.documentId ?? document.document_id) !== Number(documentId)));
  };

  const handleNewChat = () => {
    window.scrollTo({ top: 0, left: 0 });
    localThreadMessagesRef.current = null;
    handledInitialMessageKeyRef.current = null;
    disconnect();
    historyLoadRequestIdRef.current += 1;
    setMessages([]);
    setActiveSessionId(null);
    setSelectedCourses([]);
    setSelectedDocuments([]);
    setHighlightedMessageId(null);
    setSelectedSource(null);
    refreshRecentThreads();
  };

  const handleThreadSelect = useCallback((thread) => {
    if (!thread?.id) return;
    loadSessionMessages(thread.id);
  }, [loadSessionMessages]);

  const handleDeleteThread = useCallback(async (thread) => {
    if (!thread?.id) return;
    const confirmed = await ask({
      title: 'Delete chat history?', confirmLabel: 'Delete', danger: true,
      message: `Delete chat history "${thread.title}"?`,
    });
    if (!confirmed) return;

    deleteAiChatSession({ ...thread, userId: getDefaultAiUserId() })
      .then(() => {
        refreshRecentThreads();
        const deletedSessionId = Number(thread.id);
        const currentSessionId = Number(activeSessionId ?? chatId);
        if (Number.isFinite(deletedSessionId) && deletedSessionId === currentSessionId) {
          localThreadMessagesRef.current = null;
          setMessages([]);
          setActiveSessionId(null);
          setSelectedCourses([]);
          setSelectedDocuments([]);
          setHighlightedMessageId(null);
          setSelectedSource(null);
          navigate('/student/ai-tutor', { replace: true });
        }
      })
      .catch(error => {
        window.alert(error?.message || 'Could not delete this chat history.');
      });
  }, [ask, activeSessionId, chatId, navigate, refreshRecentThreads]);

  return (
    <div className="ai-chat-shell" style={{ display: 'flex', height: 'calc(100vh - 78px)', width: '100%', minWidth: 0, overflow: 'hidden', background: 'var(--dark-inset, #fafafa)' }}>
      <ChatSidebar
        threads={localThreads}
        citedSources={citedSources}
        onSourceClick={handleSourceClick}
        onNewChat={handleNewChat}
        onThreadSelect={handleThreadSelect}
        onDeleteThread={handleDeleteThread}
        recentError={recentError}
        courseFolders={courseFolders}
      />
      <div className="ai-chat-main" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 40px', overflow: 'hidden' }}>
        <main ref={scrollArea} onScroll={({ currentTarget: el }) => {
          followBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
        }} style={{ flex: 1, overflowY: 'auto', padding: '40px 0' }}>
          <div style={{ maxWidth: '800px', margin: '0 auto' }}>
            {messages.map((msg, index) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                isHighlighted={msg.id === highlightedMessageId}
                onSourceClick={handleSourceClick}
                onRetry={!busy && index === messages.length - 1 && messages[index - 1]?.role === 'user'
                  ? () => handleSendMessage(messages[index - 1].content, msg) : undefined}
                onFollowUp={handleSendMessage}
              />
            ))}
          </div>
        </main>
        <ChatInput
          onSendMessage={handleSendMessage}
          studyMode={studyMode}
          onStudyModeChange={setStudyMode}
          busy={busy}
          onStop={() => activeRequest.current?.abort()}
          selectedCourses={selectedCourses}
          selectedDocuments={selectedDocuments}
          onAddCourse={handleAddCourse}
          onRemoveCourse={handleRemoveCourse}
          onAddDocument={handleAddDocument}
          onRemoveDocument={handleRemoveDocument}
          libraryCourses={libraryCourses}
          libraryDocuments={selectedSubjectDocuments}
          libraryCoursesError={libraryCoursesError}
          libraryDocumentsLoading={libraryDocumentsLoading}
          libraryDocumentsError={libraryDocumentsError}
        />
      </div>
      <Modal
        isOpen={Boolean(selectedSource)}
        title={selectedSource ? getSourceName(selectedSource) : 'Source preview'}
        onClose={() => setSelectedSource(null)}
        contentClassName="modal-content-wide"
      >
        {selectedSource && (
          <div className="source-preview-modal" style={{ color: 'var(--dark-title, #1f2937)', width: '100%' }}>
            {(() => {
              const sourceName = getSourceName(selectedSource);
              const documentId = getSourceDocumentId(selectedSource);
              const fileExt = sourceName.split('.').pop()?.toUpperCase() || 'FILE';

              if (documentId) {
                return (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid var(--dark-border, #e5e7eb)', paddingBottom: '12px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--dark-muted, #64748b)', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                          Document Preview{selectedSource.page ? ' · Page ' + selectedSource.page : ''}
                        </div>
                        {getSourceSubjectName(selectedSource) && (
                          <div style={{ marginTop: '3px', color: 'var(--dark-muted, #64748b)', fontSize: '0.7rem', fontWeight: 650 }}>
                            {getSourceSubjectName(selectedSource)}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <span style={{ borderRadius: '999px', background: 'var(--dark-selected, #eef2ff)', color: 'var(--dark-accent, #4338ca)', padding: '6px 10px', fontSize: '0.78rem', fontWeight: 800 }}>
                          {fileExt}
                        </span>
                        <button
                          type="button"
                          onClick={handleSourceDownload}
                          style={{ borderRadius: '10px', background: '#4f46e5', color: '#fff', padding: '5px 10px', fontSize: '12px', fontWeight: 700, textDecoration: 'none' }}
                        >
                          Download
                        </button>
                      </div>
                    </div>

                    {selectedSource.summaryPreview || selectedSource.summary_preview ? (
                      <div className="source-preview-summary">
                        <strong style={{ color: 'var(--dark-accent, #312e81)' }}>
                          {selectedSource.quote ? 'Quoted passage: ' : 'Matched summary: '}
                        </strong>
                        {getSourceExcerpt(selectedSource)}
                      </div>
                    ) : null}

                    <div className="source-preview-scroll" style={{ overflow: 'hidden', background: 'var(--dark-inset, #f1f5f9)', borderRadius: '12px', border: '1px solid var(--dark-border, #e5e7eb)' }}>
                      {sourcePreviewLoading ? (
                        <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--dark-muted, #64748b)', fontWeight: 700 }}>
                          Loading preview...
                        </div>
                      ) : sourcePreviewUrl ? (
                        <iframe
                          src={selectedSource.page && fileExt === 'PDF'
                            ? sourcePreviewUrl + '#page=' + selectedSource.page : sourcePreviewUrl}
                          title={sourceName}
                          style={{ width: '100%', height: '100%', border: 0, background: 'var(--color-surface)' }}
                        />
                      ) : (
                        <div className="error-message" style={{ height: '100%', display: 'grid', placeItems: 'center', padding: '24px', textAlign: 'center' }}>
                          {sourcePreviewError || 'Could not load document preview.'}
                        </div>
                      )}
                    </div>
                  </>
                );
              }

              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid var(--dark-border, #e5e7eb)', paddingBottom: '12px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.78rem', color: 'var(--dark-muted, #64748b)', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                        Document Preview
                      </div>
                      <div style={{ marginTop: '4px', fontSize: '0.89rem', fontWeight: 850, color: 'var(--dark-title, #111827)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {sourceName}
                      </div>
                    </div>
                    <span style={{ borderRadius: '999px', background: 'var(--dark-inset, #f1f5f9)', color: 'var(--dark-copy, #475569)', padding: '6px 10px', fontSize: '0.78rem', fontWeight: 800 }}>
                      Not linked
                    </span>
                  </div>

                  <div style={{ minHeight: '360px', display: 'grid', placeItems: 'center', borderRadius: '12px', border: '1px dashed var(--dark-control, #cbd5e1)', background: 'var(--dark-inset, #f8fafc)', padding: '32px', textAlign: 'center' }}>
                    <div style={{ maxWidth: '520px' }}>
                      <div style={{ width: '52px', height: '52px', borderRadius: '14px', background: 'var(--dark-selected, #eef2ff)', color: 'var(--dark-accent, #4f46e5)', display: 'grid', placeItems: 'center', margin: '0 auto 14px', fontWeight: 900 }}>
                        PDF
                      </div>
                      <h3 style={{ margin: '0 0 8px', fontSize: '0.89rem', color: 'var(--dark-title, #111827)' }}>
                        Could not find this document in your Library
                      </h3>
                      <p style={{ margin: 0, color: 'var(--dark-muted, #64748b)', lineHeight: 1.65 }}>
                        This citation only contains the file name, so AI Chat cannot open the real preview yet. Ask a new question after the latest backend source format is saved, or make sure a document with this exact name exists in your Library.
                      </p>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default StudentAIChatPage;

