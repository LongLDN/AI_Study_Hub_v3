import React, { useRef, useEffect } from 'react';
import SourceReferenceCard from './SourceReferenceCard';
import fstudyAvatar from '../../../assets/chat/fstudy-chatbot-avatar.png';
import userAvatar from '../../../assets/logos/logo.png';

import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Copy, RotateCcw, CornerDownRight } from 'lucide-react';
import './chat-answer.css';

const plugins = [remarkGfm, remarkMath];
const math = [[rehypeKatex, { trust: false, maxExpand: 500, maxSize: 20 }]];
const elements = {
  table: ({ children }) => <div className="answer-table"><table>{children}</table></div>,
  img: ({ alt }) => <span>{alt}</span>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
};

export function renderMessageContent(content) {
  return <div className="answer-markdown">
    <Markdown remarkPlugins={plugins} rehypePlugins={math} components={elements} skipHtml>
      {String(content)}
    </Markdown>
  </div>;
}

function ChatMessage({ message, isHighlighted, onSourceClick, onRetry, onFollowUp }) {
  const [copyState, setCopyState] = React.useState('');
  useEffect(() => {
    if (!copyState) return;
    const timer = setTimeout(() => setCopyState(''), 2200);
    return () => clearTimeout(timer);
  }, [copyState]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopyState('Copied');
    } catch {
      setCopyState('Select text to copy');
    }
  }
  const isUser = message.role === 'user';
  const displayedSources = Array.isArray(message.sources) ? message.sources : [];
  const suggestions = message.suggestions?.length ? message.suggestions
    : !displayedSources.length ? []
    : new Intl.Locale(navigator.language).language === 'vi'
      ? ['Cho mình một ví dụ thực tế', 'Giải thích lại từng bước']
      : ['Give me a practical example', 'Explain this step by step'];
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
          {isUser || message.isPending
            ? <span style={{ whiteSpace: 'pre-wrap' }}>{message.content}</span>
            : renderMessageContent(message.content)}
        </div>
        
        {displayedSources.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {displayedSources.map((src, idx) => (
              <SourceReferenceCard key={idx} source={src} onClick={onSourceClick} />
            ))}
          </div>
        )}
        {!isUser && !message.isPending && (
          <div className="answer-actions">
            {!message.isError && <button type="button" onClick={copy}>
              <Copy size={14} /> <span aria-live="polite">{copyState || 'Copy'}</span>
            </button>}
            {onRetry && <button type="button" onClick={onRetry}>
              <RotateCcw size={14} /> {message.isError || message.stopped ? 'Try again' : 'Regenerate'}
            </button>}
            {message.stopped && <small>Stopped</small>}
            {message.notice && <small role="status">{message.notice}</small>}
          </div>
        )}
        {onRetry && !message.isError && !message.stopped && !message.isPending &&
          suggestions.map((question, index) => (
            <button className="answer-followup" type="button" key={index} onClick={() => onFollowUp(question)}>
              <CornerDownRight size={15} />{question}
            </button>
          ))}
      </div>
    </div>
  );
}

export default React.memo(ChatMessage);
