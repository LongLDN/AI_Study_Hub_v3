import { useState } from 'react';
import { Check, FileText, Globe2, Plus, Search, UsersRound, UserRound, X } from 'lucide-react';
import './chat-picker.css';

function SelectionTag({ label, title, isFile, onRemove }) {
  return (
    <span className={`chat-selection-tag${isFile ? ' is-file' : ''}`} title={title || label}>
      {isFile && <FileText size={14} aria-hidden="true" />}
      <span>{label}</span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`}>
        <X size={13} aria-hidden="true" />
      </button>
    </span>
  );
}

function ChatInput({
  onSendMessage, draft, onDraftChange, busy = false, onStop,
  studyMode = 'general', onStudyModeChange,
  selectedCourses = [],
  selectedDocuments = [],
  onAddCourse,
  onRemoveCourse,
  onAddDocument,
  onRemoveDocument,
  libraryCourses = [],
  libraryDocuments = [],
  libraryCoursesError = '',
  libraryDocumentsLoading = false,
  libraryDocumentsError = ''
}) {
  const [localText, setLocalText] = useState('');
  const text = draft ?? localText;
  const setText = onDraftChange ?? setLocalText;
  const [isCoursePickerOpen, setIsCoursePickerOpen] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');
  const [documentSearch, setDocumentSearch] = useState('');
  const [courseSource, setCourseSource] = useState('all');
  const [fileSource, setFileSource] = useState('all');
  const selectedCourseCodes = selectedCourses.map(course => course.code);
  const selectedDocumentIds = selectedDocuments.map(document => Number(document.documentId ?? document.document_id));
  const filteredCourses = libraryCourses.filter(course => {
    if (courseSource === 'home' && !course.inHome) return false;
    if (courseSource === 'library' && !course.inLibrary) return false;
    if (courseSource === 'shared' && !course.inShared) return false;
    const query = courseSearch.trim().toLowerCase();
    if (!query) return true;

    return `${course.code} ${course.name} ${course.semester}`.toLowerCase().includes(query);
  });
  const fileQuery = documentSearch.trim().toLowerCase();
  const filteredDocuments = libraryDocuments.filter(document => {
    if (fileSource === 'public' && !document.isPublic) return false;
    if (fileSource === 'mine' && !document.isMine) return false;
    if (fileSource === 'shared' && !document.isShared) return false;
    return `${document.title || ''} ${document.documentName || ''}`.toLowerCase().includes(fileQuery);
  });

  const handleSend = () => {
    if (!busy && text.trim()) {
      onSendMessage?.(text);
      setText('');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-input" style={{ width: '100%', paddingBottom: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {(selectedCourses.length > 0 || selectedDocuments.length > 0) && (
        <div className="chat-selection-tags">
          {selectedCourses.map(course => (
            <SelectionTag key={course.code} label={course.code} title={course.name}
              onRemove={() => onRemoveCourse?.(course.code)} />
          ))}
          {selectedDocuments.map(document => {
            const id = Number(document.documentId ?? document.document_id);
            const name = document.title || document.documentName || document.document_name || 'Selected document';
            return (
              <SelectionTag key={`file-${id}`} isFile label={name}
                onRemove={() => onRemoveDocument?.(id)} />
            );
          })}
        </div>
      )}

      <style>{`
        .chat-course-picker-btn {
          background: transparent;
          flex-shrink: 0;
          border: none;
          cursor: pointer;
          color: var(--dark-copy, #475569);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          transition: all 0.2s ease;
          padding: 0;
        }
        .chat-course-picker-btn:hover {
          background-color: var(--dark-inset, #f1f5f9);
          color: var(--dark-title, #1e293b);
        }
        .chat-course-picker-btn.active {
          background-color: #4f46e5;
          color: white;
        }
      `}</style>
      <div style={{ 
        width: '100%', 
        maxWidth: '840px', 
        background: 'var(--color-surface)',
        border: '1px solid var(--dark-border, #e2e8f0)',
        borderRadius: '24px', 
        padding: '8px 16px', 
        display: 'flex', 
        alignItems: 'center', 
        gap: '12px',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
        position: 'relative'
      }}>
        {isCoursePickerOpen && (
          <div className="chat-course-picker">
            <div className="chat-course-picker-header">
              <strong>Choose subjects</strong>
              <button type="button" className="compact-close" onClick={() => setIsCoursePickerOpen(false)}>
                Close
              </button>
            </div>

            <div className="chat-course-picker-body">
              <div className="chat-picker-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search subjects"
                  value={courseSearch}
                  onChange={event => setCourseSearch(event.target.value)}
                  placeholder="Search subjects..."
                />
                <select aria-label="Subject source" value={courseSource} onChange={event => setCourseSource(event.target.value)}>
                  <option value="all">All sources</option>
                  <option value="home">Home</option>
                  <option value="library">My library</option>
                  <option value="shared">Shared with me</option>
                </select>
              </div>
              <div className="chat-course-picker-list">
                {libraryCoursesError && <div className="error-message">{libraryCoursesError}</div>}
                {!libraryCoursesError && filteredCourses.length === 0 && (
                  <div className="chat-picker-message">No matching subjects.</div>
                )}
                {filteredCourses.map(course => {
                  const isSelected = selectedCourseCodes.includes(course.code);
                  return (
                    <button
                      type="button"
                      key={course.code}
                      onClick={() => {
                        if (isSelected) onRemoveCourse?.(course.code);
                        else onAddCourse?.(course);
                        setDocumentSearch('');
                      }}
                      aria-label={isSelected ? `Remove ${course.code}` : `Select ${course.code}`}
                      className="chat-course-picker-item"
                      title={[course.name, course.inHome && 'Home', course.inLibrary && 'My library', course.inShared && 'Shared with me'].filter(Boolean).join(' · ')}
                      aria-pressed={isSelected}
                    >
                      <span>{course.code}</span>
                      <span aria-hidden="true" className="chat-course-picker-circle">
                        {isSelected ? <Check size={13} strokeWidth={2.5} /> : <Plus size={13} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedCourses.length > 0 && (
                <>
                  <div className="chat-document-header">
                    <div>
                      <strong>Optional document focus</strong>
                      <span className="chat-file-count" aria-live="polite">
                        {selectedDocuments.length ? `${selectedDocuments.length} selected` : 'Select one or more files'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectedDocumentIds.forEach(id => onRemoveDocument?.(id))}
                      aria-pressed={selectedDocuments.length === 0}
                    >
                      {selectedDocuments.length === 0 && <Check size={13} aria-hidden="true" />}
                      All documents
                    </button>
                  </div>
                  <div className="chat-picker-search">
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search documents"
                      value={documentSearch}
                      onChange={event => setDocumentSearch(event.target.value)}
                      placeholder="Search files..."
                    />
                    <select aria-label="Document source" value={fileSource} onChange={event => setFileSource(event.target.value)}>
                      <option value="all">All files</option>
                      <option value="public">Public</option>
                      <option value="mine">My files</option>
                      <option value="shared">Shared with me</option>
                    </select>
                  </div>
                  <div className="chat-document-list">
                    {libraryDocumentsLoading && (
                      <div className="chat-picker-message">Loading documents in the selected subject...</div>
                    )}
                    {!libraryDocumentsLoading && libraryDocumentsError && (
                      <div className="error-message">{libraryDocumentsError}</div>
                    )}
                    {!libraryDocumentsLoading && !libraryDocumentsError && filteredDocuments.length === 0 && (
                      <div className="chat-picker-message">No matching documents.</div>
                    )}
                    {!libraryDocumentsLoading && filteredDocuments.map(document => {
                      const documentId = Number(document.documentId ?? document.document_id);
                      const isSelected = selectedDocumentIds.includes(documentId);
                      const fileName = document.documentName || document.document_name;
                      const name = document.title || fileName || 'Untitled document';
                      const status = String(document.summaryStatus || document.summary_status || 'PENDING').toUpperCase();
                      const statusLabel = status === 'COMPLETED' ? 'Ready' : status === 'FAILED' ? 'Extraction failed' : 'Extracting';

                      return (
                        <button
                          type="button"
                          key={documentId}
                          className="chat-document-picker-item"
                          aria-pressed={isSelected}
                          title={fileName && fileName !== name ? `${name} — ${fileName}` : name}
                          onClick={() => {
                            if (isSelected) onRemoveDocument?.(documentId);
                            else onAddDocument?.(document);
                          }}
                        >
                          {document.isShared
                            ? <UsersRound size={16} aria-label="Shared with me" />
                            : document.isPublic
                            ? <Globe2 size={16} aria-label="Public" />
                            : <UserRound size={16} aria-label="My file" />}
                          <span className="chat-document-name">
                            {name}
                            {fileName && fileName !== name && <small>{fileName}</small>}
                          </span>
                          <span className="chat-document-status" data-status={status}>
                            {statusLabel}
                          </span>
                          <span className="chat-course-picker-circle" aria-hidden="true">
                            {isSelected && <Check size={13} strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsCoursePickerOpen(prev => !prev)}
          aria-label="Choose subjects from library"
          aria-expanded={isCoursePickerOpen}
          className={`chat-course-picker-btn ${isCoursePickerOpen ? 'active' : ''}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="16"></line>
            <line x1="8" y1="12" x2="16" y2="12"></line>
          </svg>
        </button>
        
        {onStudyModeChange && (
          <select
            aria-label="Study mode"
            value={studyMode}
            onChange={event => onStudyModeChange(event.target.value)}
            disabled={busy}
            style={{
              border: '1px solid var(--dark-border, #d9d9fb)', borderRadius: 9,
              background: 'var(--dark-selected, #f2f1ff)', color: 'var(--dark-accent, #5145bf)',
              fontSize: 12, fontWeight: 650, padding: '7px 4px', maxWidth: '29%', cursor: 'pointer'
            }}
          >
            <option value="general">General</option>
            <option value="study">Study</option>
            <option value="simple">Explain simply</option>
            <option value="exam">Exam prep</option>
            <option value="tutor">Tutor</option>
            <option value="quiz">Quiz</option>
            <option value="coding">Coding</option>
            <option value="summary">Summary</option>
          </select>
        )}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type your question here..."
          style={{ 
            flex: 1, 
            border: 'none', 
            background: 'transparent', 
            outline: 'none', 
            fontFamily: 'var(--chat-font-family)', 
            fontSize: '12.5px',
            color: 'var(--dark-title, #1e293b)',
            minWidth: 0, padding: '8px 0'
          }}
        />
        <button 
          aria-label={busy ? 'Stop generating' : 'Send message'}
          title={busy ? 'Stop generating' : 'Send message'}
          onClick={busy ? onStop : handleSend}
          style={{ 
            background: '#6d28d9', 
            color: 'white', 
            border: 'none', 
            borderRadius: '50%', 
            width: '32px', 
            height: '32px', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            cursor: 'pointer' 
          }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            {busy ? <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /> : <>
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </>}
          </svg>
        </button>
      </div>
      
      <div style={{ textAlign: 'center', fontSize: '0.65rem', fontWeight: '600', color: '#94a3b8', marginTop: '12px', letterSpacing: '0.5px' }}>
        AI Tutor can make mistakes. Check important information.
      </div>
    </div>
  );
}

export default ChatInput;
