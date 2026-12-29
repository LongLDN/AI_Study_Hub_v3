import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { COHORT_RE, buildTemplateFilename, template, reconcile, mergeRows } from '../../utils/curriculumExcel';
import { intakeLabel } from '../student/IntakeSelect';

export default function CourseImport({ terms, courses, items, intake, rows, error, busy, fromPublished, onDismissError, onCancel, onApply }) {
  if (!busy && !error && !rows.length) return null;
  const review = rows.length ? reconcile(rows, terms, courses, items) : [];
  const invalid = review.filter(r => r.errors.length).length;
  const termName = id => terms.find(t => t.id === id)?.name;
  return (
    <section className="cu-subcard cu-import-review">
      {busy && !rows.length && <p className="cu-muted" role="status">Reading Excel file…</p>}
      {error && (
        <div className="cu-import-error">
          <p className="error-message cu-alert" role="alert">{error}</p>
          {onDismissError && (
            <button type="button" onClick={onDismissError}>Dismiss</button>
          )}
        </div>
      )}
      {!!rows.length && (
        <>
          <div className="cu-top">
            <div>
              <h3>Review {rows.length} rows · {invalid} invalid</h3>
              <p className="cu-muted">
                Intake on publish: <b>{intakeLabel(intake)}</b>
                {fromPublished ? ' · Creating a new draft (the published version stays unchanged).' : ''}
              </p>
            </div>
          </div>
          <p className="cu-note">Matching codes keep their existing names, descriptions and documents. Courses omitted from the file stay in the list.</p>
          <div className="cu-review-list">
            {review.map(({ line, item, previous, errors, conflict }) => (
              <div key={line} className="cu-row">
                <span>
                  #{line} · <b>{item.code}</b> · {item.name}
                  {item.description && <small className="cu-review-detail">{item.description}</small>}
                  {conflict && <small className="cu-review-detail">Name in Excel: {conflict}</small>}
                </span>
                {errors.length ? (
                  <span className="error-message" role="alert">{errors.join(' · ')}</span>
                ) : (
                  <>
                    <span className="cu-pill">{item.subjectId ? 'Existing' : 'New'}</span>
                    <span className="cu-muted">{previous && termName(previous.semesterId) + ' → '}{termName(item.semesterId)}</span>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="cu-action-bar">
            <span className="cu-muted">
              {invalid ? 'Cancel and correct the invalid rows before importing again.' : 'Changes are saved when you save a draft or publish.'}
            </span>
            <div className="cu-btn-group">
              <button type="button" onClick={onCancel}>Cancel review</button>
              <button type="button" className="cu-main" disabled={!!invalid}
                onClick={() => onApply(mergeRows(items, review), intake)}>
                Apply to list
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function TemplateDialog({ terms, initialIntake, onClose, onDownloaded }) {
  const [cohort, setCohort] = useState(initialIntake?.cohort || '');
  const [entryYear, setEntryYear] = useState(String(initialIntake?.entryYear || new Date().getFullYear()));
  const [season, setSeason] = useState(initialIntake?.season || 'Spring');
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const trimmedCohort = cohort.trim();
  const cohortInvalid = trimmedCohort.length > 0 && !COHORT_RE.test(trimmedCohort);
  const filename = buildTemplateFilename({ cohort: trimmedCohort, season, entryYear });

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !downloading) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [downloading, onClose]);

  async function submit(e) {
    e.preventDefault();
    if (!filename) return;
    setDownloading(true);
    setError('');
    try {
      const intake = { cohort: trimmedCohort, season, entryYear: +entryYear };
      const buffer = await template(terms, intake);
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      onDownloaded?.(filename);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not generate the Excel template.');
    } finally {
      setDownloading(false);
    }
  }

  const portalTarget = typeof document !== 'undefined' ? (document.querySelector('.admin-shell') || document.body) : null;
  if (!portalTarget) return null;
  return createPortal(
    <div className="cu-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !downloading) onClose(); }}>
      <div className="cu-modal" role="dialog" aria-modal="true" aria-labelledby="cu-template-title">
        <div className="cu-modal-head">
          <div>
            <h2 id="cu-template-title">Download Excel template</h2>
            <p className="cu-muted">Configure the intake first so the downloaded file is already named correctly for import.</p>
          </div>
          <button type="button" className="cu-modal-close" aria-label="Close" disabled={downloading} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <form className="cu-modal-body" onSubmit={submit}>
          <div className="cu-modal-grid">
            <label className="cu-field">
              <span>Cohort</span>
              <input autoFocus required maxLength={40} placeholder="e.g. K20" aria-label="Template cohort"
                value={cohort} onChange={e => setCohort(e.target.value)} />
            </label>
            <label className="cu-field">
              <span>Entry year</span>
              <input required type="number" min="1900" max="2200" aria-label="Template entry year"
                value={entryYear} onChange={e => setEntryYear(e.target.value)} />
            </label>
            <label className="cu-field">
              <span>Entry term</span>
              <select aria-label="Template entry term" value={season} onChange={e => setSeason(e.target.value)}>
                {['Spring', 'Summer', 'Fall'].map(s => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          {cohortInvalid && (
            <p className="cu-alert" role="alert">
              Use 1–40 letters, numbers, or hyphens starting with a letter or number (no spaces).
            </p>
          )}
          <div className="cu-filename-preview">
            <span>File name</span>
            <strong className={filename ? '' : 'cu-muted'}>
              {filename || 'Enter a cohort (e.g. K20) and year (1900–2200)'}
            </strong>
          </div>
          <p className="cu-note">
            Keep this file name when importing. If you reuse the file for another cohort later, rename it to <b>{'{Cohort} {Season} {Year}.xlsx'}</b>.
          </p>
          {error && <p className="error-message cu-alert" role="alert">{error}</p>}
          <div className="cu-modal-foot">
            <button type="button" className="cu-btn-ghost" disabled={downloading} onClick={onClose}>Cancel</button>
            <button type="submit" className="cu-main" disabled={!filename || downloading}>
              <Download size={15} aria-hidden="true" />
              <span>{downloading ? 'Preparing…' : 'Download template'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    portalTarget
  );
}
