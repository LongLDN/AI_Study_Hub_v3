import React, { useRef, useEffect } from 'react';
import SourceReferenceCard from './SourceReferenceCard';
import fstudyAvatar from '../../../assets/chat/fstudy-chatbot-avatar.png';
import userAvatar from '../../../assets/logos/logo.png';

function renderInlineMarkdown(text, keyPrefix) {
  const segments = String(text).split(/(\*\*[^*]+\*\*)/g);

  return segments.map((segment, index) => {
    const key = `${keyPrefix}-${index}`;
    if (segment.startsWith('**') && segment.endsWith('**')) {
      return (
        <strong key={key} style={{ color: 'var(--dark-accent, #4338ca)', fontWeight: 800 }}>
          {segment.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={key}>{segment}</React.Fragment>;
  });
}

function renderTextLine(line, key, isFirstLine) {
  const trimmed = line.trim();
  const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
  if (headingMatch) {
    return (
      <h3 key={key} style={{ margin: isFirstLine ? 0 : '12px 0 4px', color: 'var(--dark-accent, #312e81)', fontSize: '0.875rem', fontWeight: 850 }}>
        {renderInlineMarkdown(headingMatch[1], key)}
      </h3>
    );
  }

  const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
  if (bulletMatch) {
    return (
      <div key={key} style={{ display: 'flex', gap: '8px', margin: isFirstLine ? 0 : '8px 0 0', alignItems: 'flex-start' }}>
        <span style={{ color: 'var(--dark-accent, #4f46e5)', lineHeight: '1.65' }}>•</span>
        <p style={{ margin: 0, flex: 1 }}>
          {renderInlineMarkdown(bulletMatch[1], key)}
        </p>
      </div>
    );
  }

  const titleMatch = trimmed.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);
  if (titleMatch) {
    const title = titleMatch[2] ? titleMatch[1].replace(/:\s*$/, '') : titleMatch[1];
    return (
      <p key={key} style={{ margin: isFirstLine ? 0 : '10px 0 0' }}>
        <strong style={{ color: 'var(--dark-accent, #4338ca)', fontWeight: 850 }}>{title}</strong>
        {titleMatch[2] ? `: ${titleMatch[2]}` : ''}
      </p>
    );
  }

  return (
    <p key={key} style={{ margin: isFirstLine ? 0 : '8px 0 0' }}>
      {renderInlineMarkdown(trimmed, key)}
    </p>
  );
}

export function renderMessageContent(content) {
  const parts = String(content).split(/```(\w+)?\n?([\s\S]*?)```/g);

  return parts.map((part, index) => {
    if (index % 3 === 0) {
      return part
        .split('\n')
        .filter(line => line.trim())
        .map((line, lineIndex) => renderTextLine(line, `${index}-${lineIndex}`, lineIndex === 0));
    }

    if (index % 3 === 1) {
      return null;
    }

    const language = parts[index - 1];

    return (
      <div key={index} style={{ margin: '12px 0 0' }}>
        {language && (
          <div style={{
            background: '#1e293b',
            color: '#cbd5e1',
            borderRadius: '8px 8px 0 0',
            padding: '6px 12px',
            fontSize: '0.6875rem',
            fontWeight: '700',
            textTransform: 'uppercase'
          }}>
            {language}
          </div>
        )}
        <pre
        style={{
          background: '#0f172a',
          color: '#e2e8f0',
          borderRadius: language ? '0 0 8px 8px' : '8px',
          padding: '14px',
          margin: 0,
          overflowX: 'auto',
          whiteSpace: 'pre',
          fontFamily: 'var(--chat-code-font-family)',
          fontSize: '0.75rem',
          lineHeight: '1.5'
        }}
      >
          <code>{part.trim()}</code>
      </pre>
      </div>
    );
  });
}

function ChatMessage({ message, isHighlighted, onSourceClick }) {
  const isUser = message.role === 'user';
  const displayedSources = Array.isArray(message.sources) ? message.sources.slice(0, 1) : [];
  const messageRef = useRef(null);

  useEffect(() => {
    if (isHighlighted && messageRef.current) {
      messageRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isHighlighted]);

  return (
    <div 
      ref={messageRef} 
      className={`chat-message ${isHighlighted ? 'chat-message-highlighted' : ''}`}
      style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexDirection: isUser ? 'row-reverse' : 'row' }}
    >
      <div style={{ flexShrink: 0 }}>
        {isUser ? (
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: 'var(--dark-selected, #e0e7ff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <img
              src={userAvatar}
              alt="User avatar"
              style={{ width: '70%', height: '70%', objectFit: 'contain' }}
            />
          </div>
        ) : (
          <img
            src={fstudyAvatar}
            alt="FSTUDY chatbot"
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              objectFit: 'cover',
              display: 'block',
              background: 'var(--color-surface)',
              boxShadow: '0 2px 10px rgba(99, 102, 241, 0.12)'
            }}
          />
        )}
      </div>
      
      <div style={{ flex: 1, minWidth: 0, maxWidth: '80%', display: 'flex', flexDirection: 'column', alignItems: isUser ? 'flex-end' : 'flex-start' }}>
        <div className={message.isError ? "error-message" : undefined} style={{
          background: isUser ? 'var(--primary-light, #e6f0ff)' : 'var(--surface)', 
          border: isUser ? 'none' : '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          boxSizing: 'border-box',
          maxWidth: '100%',
          minHeight: '42px',
          padding: '6px 14px',
          overflowWrap: 'anywhere',
          borderRadius: '8px', 
          borderTopRightRadius: isUser ? 0 : '8px',
          borderTopLeftRadius: !isUser ? 0 : '8px',
          fontFamily: 'var(--chat-font-family)',
          fontSize: '0.8125rem',
          fontWeight: 400,
          letterSpacing: 0,
          lineHeight: '1.6',
          color: 'var(--dark-title, #111827)'
        }}>
          {renderMessageContent(message.content)}
        </div>
        
        {displayedSources.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {displayedSources.map((src, idx) => (
              <SourceReferenceCard key={idx} source={src} onClick={onSourceClick} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ChatMessage;
