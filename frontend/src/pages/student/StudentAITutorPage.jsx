import { useConfirm } from '../../components/common/ConfirmModal';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import ChatSidebar from '../../components/student/chat/ChatSidebar';
import ChatInput from '../../components/student/chat/ChatInput';
import { deleteAiChatSession, getDefaultAiUserId, listAiChatSessions } from '../../services/aiChatService';
import useTutorLibrary from '../../components/student/chat/useTutorLibrary';

function mapBackendSessionToThread(session) {
  const id = session?.sessionId ?? session?.session_id;
  const title = session?.sessionTitle ?? session?.session_title ?? 'New AI Chat';

  return {
    id,
    title,
    topic: 'Saved chat',
    updatedAt: session?.updatedAt || session?.updated_at || session?.createdAt || session?.created_at || ''
  };
}

function StudentAITutorPage() {
  const ask = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const sharedFileId = location.state?.sharedFileId;
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [recentThreads, setRecentThreads] = useState([]);
  const [recentError, setRecentError] = useState('');
  const { libraryCourses, libraryCoursesError, selectedSubjectDocuments, libraryDocuments, catalogReady,
    libraryDocumentsLoading, libraryDocumentsError } = useTutorLibrary(selectedCourses);
  const [selectedDocuments, setSelectedDocuments] = useState([]);
  const [shareError, setShareError] = useState('');
  useEffect(() => {
    if (!sharedFileId || !catalogReady) return;
    const file = libraryDocuments.find(doc => doc.isShared && doc.documentId === Number(sharedFileId));
    const course = file && libraryCourses.find(item => item.subjectIds.includes(file.subjectId));
    if (course) {
      setSelectedCourses([course]);
      setSelectedDocuments([file]);
    } else {
      setShareError('This shared file is no longer available.');
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [sharedFileId, catalogReady, libraryDocuments, libraryCourses, location.pathname, navigate]);
  const refreshRecentThreads = useCallback(() => {
    listAiChatSessions(getDefaultAiUserId())
      .then(sessions => {
        setRecentError('');
        if (Array.isArray(sessions)) {
          setRecentThreads(sessions.map(mapBackendSessionToThread).filter(thread => thread.id));
        }
      })
      .catch(error => {
        setRecentError(error?.message || 'Cannot load recent chats from backend.');
        setRecentThreads([]);
      });
  }, []);

  useEffect(() => {
    refreshRecentThreads();
  }, [refreshRecentThreads]);


  const handleDeleteThread = useCallback(async (thread) => {
    if (!thread?.id) return;
    const confirmed = await ask({
      title: 'Delete chat history?', confirmLabel: 'Delete', danger: true,
      message: `Delete chat history "${thread.title}"?`,
    });
    if (!confirmed) return;

    deleteAiChatSession({ ...thread, userId: getDefaultAiUserId() })
      .then(() => refreshRecentThreads())
      .catch(error => {
        window.alert(error?.message || 'Could not delete this chat history.');
      });
  }, [ask, refreshRecentThreads]);

  const [draft, setDraft] = useState('');
  const [studyMode, setStudyMode] = useState('general');
  const actionCards = [
    {
      title: 'Summarize notes',
      mode: 'summary',
      description: 'Summarize the key ideas in my materials',
      tone: 'var(--dark-selected, #ede9fe)',
      stroke: 'var(--dark-accent, #6d28d9)',
      icon: (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
        </>
      )
    },
    {
      title: 'Practice Exam',
      mode: 'quiz',
      description: 'Quiz me on my study materials',
      tone: 'var(--dark-selected, #f1ebff)',
      stroke: 'var(--dark-accent, #7c3aed)',
      icon: (
        <>
          <path d="M9 11l3 3L22 4"></path>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </>
      )
    },
    {
      title: 'Explain concepts',
      mode: 'simple',
      description: 'Explain the main concepts in simple terms',
      tone: 'var(--dark-warning-bg, #f4eee6)',
      stroke: 'var(--dark-warning, #8a6a3e)',
      icon: (
        <>
          <path d="M12 2a7 7 0 0 0-4 12.75V17h8v-2.25A7 7 0 0 0 12 2z"></path>
          <path d="M9 21h6"></path>
          <path d="M10 17h4"></path>
        </>
      )
    }
  ];

  const handleSendMessage = (text) => {
    navigate('/student/ai-tutor/chat', {
      state: { initialMessage: text, selectedCourses, selectedDocuments, studyMode }
    });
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

  return (
    <div className="ai-tutor-shell" style={{ display: 'flex', height: 'calc(100vh - 78px)', width: '100%', minWidth: 0, overflow: 'hidden', background: 'linear-gradient(135deg, #ffffff 0%, #fbfaff 62%, #f7f4ff 100%)' }}>
      <ChatSidebar threads={recentThreads} recentError={recentError} onDeleteThread={handleDeleteThread} variant="newChat" />
      <div className="ai-tutor-main" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', padding: '0 40px', overflow: 'hidden' }}>
        <main className="ai-tutor-hero" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minWidth: 0 }}>
          
          <div style={{ 
            width: '58px', 
            height: '58px', 
            background: 'linear-gradient(135deg, #3526c4, #7c3aed)', 
            borderRadius: '14px', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: 'white',

            boxShadow: '0 18px 30px rgba(76, 29, 149, 0.22)',
            transform: 'rotate(3deg)'
          }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.912 5.813a2 2 0 0 0 1.272 1.272L21 12l-5.813 1.912a2 2 0 0 0-1.272 1.272L12 21l-1.912-5.813a2 2 0 0 0-1.272-1.272L3 12l5.813-1.912a2 2 0 0 0 1.272-1.272L12 3z"></path>
            </svg>
          </div>

          <h1 className="ai-tutor-title" style={{ lineHeight: 1.18, fontWeight: '850', color: 'var(--dark-title, #111827)', margin: '0 0 10px', textAlign: 'center', maxWidth: '760px', letterSpacing: '-0.01em' }}>
            What would you like to <span style={{ color: '#3329b7', textDecoration: 'underline', textDecorationColor: '#3329b7', textDecorationThickness: '3px', textUnderlineOffset: '6px' }}>study today?</span>
          </h1>
          
          <p className="ai-tutor-subtitle" style={{ color: '#5f6678', textAlign: 'center', maxWidth: '620px', lineHeight: '1.6', marginTop: 0 }}>
            Ask a question or choose a suggestion to get started.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px', width: '100%', maxWidth: '650px' }}>
            {actionCards.map((card) => (
              <button
                key={card.title}
                type="button"
                className="ai-action-card"
                onClick={() => {
                  setStudyMode(card.mode);
                  setDraft(card.description);
                }}
                style={{ 
                  minHeight: '132px',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--dark-border, #ddddea)',
                  borderRadius: '24px', 
                  padding: '14px 10px',
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  justifyContent: 'flex-start',
                  textAlign: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 16px 34px rgba(31, 41, 55, 0.04)',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                  color: 'var(--dark-title, #111827)'
                }}
              >
                <span style={{ width: '46px', height: '46px', flex: '0 0 34px', borderRadius: '14px', background: card.tone, display: 'grid', placeItems: 'center', marginBottom: '8px' }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={card.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {card.icon}
                  </svg>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '24px', width: '100%', fontSize: '12.5px', lineHeight: 1.2, fontWeight: 750, marginBottom: '4px', textAlign: 'center', overflowWrap: 'anywhere' }}>
                  {card.title}
                </span>
                <span style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', maxWidth: '160px', fontSize: '12px', lineHeight: 1.35, color: 'var(--dark-copy, #555b6d)', fontWeight: 500 }}>
                  {card.description}
                </span>
              </button>
            ))}
          </div>

        </main>
        
        {shareError && <p role="alert">{shareError}</p>}
        <ChatInput
          draft={draft} onDraftChange={setDraft}
          onSendMessage={handleSendMessage}
          studyMode={studyMode}
          onStudyModeChange={setStudyMode}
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
    </div>
  );
}

export default StudentAITutorPage;
