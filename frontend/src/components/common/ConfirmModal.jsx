import { createContext, useCallback, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const ConfirmContext = createContext(null);
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }) {
  const location = useLocation();
  const [options, setOptions] = useState(null);
  const pending = useRef(null);

  const finish = useCallback(accepted => {
    pending.current?.(accepted);
    pending.current = null;
    setOptions(null);
  }, []);

  useLayoutEffect(() => () => finish(false), [location.key, finish]);

  const ask = useCallback(options => new Promise(resolve => {
    if (pending.current) return resolve(false);
    pending.current = resolve;
    setOptions(options);
  }), []);

  return <ConfirmContext.Provider value={ask}>
    {children}
    {options && <ConfirmModal {...options} onCancel={() => finish(false)} onConfirm={() => finish(true)} />}
  </ConfirmContext.Provider>;
}

export default function ConfirmModal({
  title = 'Delete item?', message, fileName, confirmLabel = 'Delete',
  danger = Boolean(fileName), loading, onCancel, onConfirm,
}) {
  const dialog = useRef(null);
  const id = useId();
  const [processing, setProcessing] = useState(false);
  const busy = loading || processing;
  const Icon = danger ? TriangleAlert : CircleHelp;

  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  async function submit() {
    if (busy) return;
    setProcessing(true);
    try {
      await onConfirm();
    } finally {
      setProcessing(false);
    }
  }

  return createPortal(
    <dialog ref={dialog} aria-labelledby={id} aria-describedby={id + '-description'}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-[var(--surface)] text-[var(--color-text)] shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm"
      onCancel={event => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={event => {
        event.stopPropagation();
        if (!busy && event.target === event.currentTarget) onCancel();
      }}>
      <div className="p-6 text-center">
        <div className={`mx-auto mb-4 grid size-12 place-items-center rounded-2xl ${danger
          ? 'bg-red-500/10 text-red-600 dark:text-red-400'
          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'}`}>
          <Icon size={24} aria-hidden="true" />
        </div>
        <h2 id={id} className="text-lg font-bold [overflow-wrap:anywhere]">{title}</h2>
        <p id={id + '-description'} className="mt-2 text-sm leading-6 whitespace-pre-line [overflow-wrap:anywhere] text-[var(--text-muted)]">
          {message ?? <>Delete <strong>“{fileName}”</strong>? This action cannot be undone.</>}
        </p>
        <div className="mt-6 flex gap-3 text-sm font-bold">
          <button type="button" disabled={busy} onClick={onCancel}
            className="flex-1 rounded-xl border border-[var(--border)] px-3 py-3 hover:bg-[var(--surface-sunken)] disabled:opacity-50">
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={submit}
            className={`flex-1 rounded-xl px-3 py-3 text-white disabled:opacity-50 ${danger
              ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>, document.body
  );
}
