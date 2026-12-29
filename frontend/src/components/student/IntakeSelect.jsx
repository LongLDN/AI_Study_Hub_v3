import { useEffect, useState } from 'react';
import { GraduationCap, ChevronDown } from 'lucide-react';
import { libraryApi } from '../../services/libraryApi';

export function intakeLabel(i) {
  return [i.cohort, i.season + ' ' + i.entryYear, i.title].filter(Boolean).join(' · ') + (i.status === 'ARCHIVED' ? ' (archived)' : '');
}

export function CurrentSemester({terms=[],intake,value,onChange,disabled}) {
  const options = terms.filter(t => t.intakeId===Number(intake) &&
    !/^(?:other|(?:(?:semester|(?:học )?k[ỳì])\s*)?0)$/i.test(t.name.trim()))
    .sort((a,b) => a.name.localeCompare(b.name,'en',{numeric:true}));
  if (!options.length) return null;
  return <label className="flex flex-wrap items-center gap-2 text-sm my-2">
    Current semester
    <select className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200 p-2 max-w-full"
      disabled={disabled} value={value ?? ''} onChange={e => onChange(Number(e.target.value) || null)}>
      <option value="">All semesters</option>
      {options.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  </label>;
}

export default function IntakeSelect({ major, onBrowse }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [browseId,setBrowseId] = useState(undefined);
  useEffect(() => {
    let current = true;
    setBrowseId(undefined);
    setData(null);
    setError('');
    libraryApi.curriculum(major).then(result => {
      if (!current) return;
      setData(result);
      onBrowse?.(result.selected);
    }).catch(err => {
      if (current) { setError(err.message); onBrowse?.(null); }
    });
    return () => { current = false; };
  }, [major, onBrowse]);

  async function change(id) {
    setError('');
    setBusy(true);
    try {
      if (onBrowse) {
        onBrowse(id);
      } else {
        await libraryApi.setIntake(id, null);
        setData(prev => ({ ...prev, selected: id, currentSemesterId: null }));
      }
      setBrowseId(id);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (!data) return <span className="text-xs">{error || 'Loading intakes…'}</span>;
  if (!data.intakes.length) return onBrowse ? null : <span className="text-xs">No intakes published for this major yet.</span>;
  if (onBrowse) {
    const selected = browseId === undefined ? data.selected : browseId;
    const shortLabel = i => [i.cohort, [i.season, i.entryYear].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
    const current = data.intakes.find(i => i.id === selected);
    const labels = data.intakes.map(shortLabel);
    const optionLabel = (i, index) => {
      const label = labels[index];
      if (!label || labels.indexOf(label) !== labels.lastIndexOf(label)) return intakeLabel(i);
      return label + (i.status === 'ARCHIVED' ? ' (archived)' : '');
    };
    return <label title={current ? intakeLabel(current) : 'Entry intake'}
      className="relative inline-flex items-center gap-2 w-[210px] px-3 min-h-8 py-1.5 rounded-xl text-xs font-medium shadow-sm border border-indigo-500/30 bg-indigo-500/10 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 focus-within:ring-2 focus-within:ring-indigo-500">
      <GraduationCap size={16} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{current ? shortLabel(current) || current.title : 'All intakes'}</span>
      <ChevronDown size={14} aria-hidden="true" className="shrink-0 ml-auto" />
      <select aria-label="Entry intake" className="absolute inset-0 w-full h-full opacity-0 text-xs text-slate-800 bg-white dark:text-slate-100 dark:bg-slate-900"
        value={selected ?? ''} onChange={e => change(Number(e.target.value) || null)}>
        <option value="">All intakes</option>
        {data.intakes.map((i, index) => <option key={i.id} value={i.id} title={intakeLabel(i)}>{optionLabel(i, index)}</option>)}
      </select>
    </label>;
  }
  return <div className="text-sm text-slate-600 dark:text-slate-300"><label className="flex flex-col gap-2 text-xs font-semibold text-gray-500">
    Entry intake
    <select className="h-11 w-full min-w-0 truncate rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-medium text-gray-800 hover:border-indigo-400 focus:ring-2 focus:ring-indigo-400"
      disabled={busy} value={(browseId === undefined ? data.selected : browseId) ?? ''} onChange={e => change(Number(e.target.value) || null)}>
      <option value="">Not assigned</option>
      {data.intakes.map(i => <option key={i.id} value={i.id}>{intakeLabel(i)}</option>)}
    </select>
  </label>
    {error && <span className="error-message" role="alert">{error}</span>}
  </div>;
}
