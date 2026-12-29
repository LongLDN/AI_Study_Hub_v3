import { useConfirm } from '../common/ConfirmModal';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CalendarDays, Download, Layers, Upload, Users } from 'lucide-react';
import { SemesterForm, SemesterEditor } from './SemesterEditor';
import { adminService as api } from '../../services/adminService';
import { intakeLabel } from '../student/IntakeSelect';
import './Curricula.css';
import CourseImport, { TemplateDialog } from './CourseImport';
import { parseIntake, readRows, withOther } from '../../utils/curriculumExcel';
import { previousIntake } from '../../utils/previousIntake';

const byName = (a,b) => a.name.localeCompare(b.name, 'en', { numeric: true });
const option = item => <option key={item.id} value={item.id}>{item.name}</option>;
const courseLabel = c => [c.code, c.name].filter(Boolean).join(' · ');
const courseOption = c => <option key={c.id} value={c.id}>{courseLabel(c)}</option>;
const intakeOption = i => <option key={i.id} value={i.id}>{intakeLabel(i)}</option>;

const pages = [
  ['Versions', Layers],
  ['Intakes', CalendarDays],
  ['Students', Users],
];

export default function Curricula({ majors, close, fromMajor }) {
  const [params,setParams] = useSearchParams();
  const major = params.get('majorId') || '';
  const tab = pages.find(([page]) => page.toLowerCase()===params.get('curricula'))?.[0] || 'Versions';
  const [selection,setSelection] = useState(null);
  const [counts,setCounts] = useState(null);
  const [templateOpen,setTemplateOpen] = useState(false);
  const [pendingFile,setPendingFile] = useState(null);
  const [excelState,setExcelState] = useState({ ready: false, busy: false, hasTerms: false });
  const fileRef = useRef(null);
  useEffect(() => {
    setCounts(null);
    setTemplateOpen(false);
    setPendingFile(null);
    setExcelState({ ready: false, busy: false, hasTerms: false });
  }, [major]);
  function viewVersion(id) {
    setSelection({id,major});
    setParams({majorId:major,curricula:'versions'});
  }
  function handlePickExcel(file) {
    if (!file) return;
    setParams({ majorId: major, curricula: 'versions' });
    setPendingFile({ file, seq: Date.now() });
  }
  return <div className="cu-page">
    <div className="cu-header-wrap">
      <button type="button" className="cu-back-link" onClick={close}>
        <ArrowLeft size={15} aria-hidden="true" />
        <span>{fromMajor ? 'Majors' : 'Library'}</span>
      </button>
      <header className="admin-page-heading cu-heading">
        <div className="cu-heading-left">
          <div className="cu-title">
            <h1>Curricula</h1>
            <select aria-label="Major" value={major} onChange={e => {
              setParams({majorId:e.target.value,curricula:tab.toLowerCase()});
              setSelection(null);
            }}>
              <option value="">Choose a major</option>{majors.map(option)}
            </select>
          </div>
          <p className="cu-subtitle">Manage curriculum versions, entry intakes, and student study plans.</p>
        </div>
        <div className="cu-heading-actions">
          <button type="button" className="cu-btn-ghost"
            disabled={!major || !excelState.ready || excelState.busy}
            title={!major ? 'Choose a major first' : undefined}
            onClick={() => setTemplateOpen(true)}>
            <Download size={15} aria-hidden="true" />
            <span>Download template</span>
          </button>
          <button type="button" className="cu-main"
            disabled={!major || !excelState.ready || !excelState.hasTerms || excelState.busy}
            title={!major ? 'Choose a major first' : undefined}
            onClick={() => fileRef.current?.click()}>
            <Upload size={15} aria-hidden="true" />
            <span>Import Excel</span>
          </button>
        </div>
      </header>
    </div>
    <div className="cu-stack">
      <nav className="cu-pages" aria-label="Curriculum pages">
        {pages.map(([page, Icon]) => {
          const count = counts?.[page.toLowerCase()];
          return (
            <Link key={page} aria-current={page===tab?'page':undefined}
              to={'?'+new URLSearchParams({majorId:major,curricula:page.toLowerCase()})}>
              <Icon size={16} aria-hidden="true" />
              <span>{page}</span>
              {typeof count === 'number' && <span className="cu-tab-count" aria-hidden="true">{count}</span>}
            </Link>
          );
        })}
      </nav>
      <section className="curricula">
        {major ? (
          <Workspace key={major} major={major} tab={tab} selection={selection} viewVersion={viewVersion}
            onCounts={setCounts} fileRef={fileRef} pendingFile={pendingFile}
            onPickExcel={handlePickExcel} onExcelConsumed={() => setPendingFile(null)}
            templateOpen={templateOpen} onCloseTemplate={() => setTemplateOpen(false)}
            onExcelState={setExcelState} />
        ) : (
          <div className="cu-empty">
            <BookOpen size={22} aria-hidden="true" />
            <p>Choose a major above to manage its curriculum versions, intakes, and students.</p>
          </div>
        )}
      </section>
    </div>
  </div>;
}


function Workspace({ major, tab, selection, viewVersion, onCounts, fileRef, pendingFile, onPickExcel, onExcelConsumed, templateOpen, onCloseTemplate, onExcelState }) {
  const [data,setData] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [importing,setImporting] = useState(false);
  const [activeIntake,setActiveIntake] = useState(null);
  useEffect(() => {
    let active = true;
    api.curricula(major).then(d => {
      if (!active) return;
      setData(d);
      onCounts?.({
        versions: d.versions?.length || 0,
        intakes: d.intakes?.length || 0,
        students: d.students?.length || 0,
      });
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [major, onCounts]);

  const terms = data ? withOther([...data.terms].sort(byName)) : [];
  useEffect(() => {
    onExcelState?.({ ready: !!data, busy: busy || importing, hasTerms: terms.length > 0 });
  }, [data, busy, importing, terms.length, onExcelState]);

  async function run(action, message, done) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      setNotice(message);
      const next = await api.curricula(major);
      setData(next);
      onCounts?.({
        versions: next.versions?.length || 0,
        intakes: next.intakes?.length || 0,
        students: next.students?.length || 0,
      });
      done?.(result, next);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const props = { data, major, run };
  return <>
    <input hidden ref={fileRef} type="file" accept=".xlsx" onChange={e => {
      const input = e.target.files[0];
      e.target.value = '';
      if (input) onPickExcel(input);
    }} />
    {error && <p className="error-message cu-alert" role="alert">{error}</p>}
    {(busy || notice) && <div className="cu-status" role="status">{busy ? 'Saving…' : notice}</div>}
    {!data && !error && <p className="cu-muted">Loading curricula…</p>}
    {data && <fieldset disabled={busy}>
      <div hidden={tab !== 'Versions'}>
        <Versions {...props} selection={selection} pendingFile={pendingFile}
          onExcelConsumed={onExcelConsumed} onImporting={setImporting} onActiveIntake={setActiveIntake} />
      </div>
      <div hidden={tab !== 'Intakes'}><Intakes {...props} viewVersion={viewVersion} /></div>
      <div hidden={tab !== 'Students'}><Students {...props} /></div>
    </fieldset>}
    {templateOpen && data && (
      <TemplateDialog terms={terms} initialIntake={activeIntake}
        onClose={onCloseTemplate}
        onDownloaded={filename => { setError(''); setNotice(`Template downloaded as ${filename}.`); }} />
    )}
  </>;
}

function Versions({ data, major, run, selection, pendingFile, onExcelConsumed, onImporting, onActiveIntake }) {
  const ask = useConfirm();
  const [review,setReview] = useState(false);
  const [id,setId] = useState(null);
  const [title,setTitle] = useState('');
  const [items,setItems] = useState([]);
  const [importKey,setImportKey] = useState(0);
  const [intake,setIntake] = useState(null);
  const [importIntake,setImportIntake] = useState(null);
  const [importRows,setImportRows] = useState([]);
  const [importError,setImportError] = useState('');
  const [importBusy,setImportBusy] = useState(false);
  const [fromPublished,setFromPublished] = useState(false);
  const mountedRef = useRef(true);
  const importRunRef = useRef(0);
  const consumedSeqRef = useRef(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const existing = intake && data.intakes.find(i => i.cohort.toUpperCase() === intake.cohort.toUpperCase()
    && i.season === intake.season && i.entryYear === intake.entryYear);
  const [pending,setPending] = useState({});
  const version = data.versions.find(v => v.id === id);
  const locked = version?.status === 'ARCHIVED';
  const editingPublished = version?.status === 'PUBLISHED';
  const terms = withOther([...data.terms].sort(byName));
  const unfinished = Object.values(pending).some(rows => rows.some(r => r.code.trim() || r.name.trim()));
  useEffect(() => { onActiveIntake?.(intake); }, [intake, onActiveIntake]);
  useEffect(() => { onImporting?.(importBusy); }, [importBusy, onImporting]);
  function clearImport() {
    setReview(false);
    setImportRows([]);
    setImportIntake(null);
    setImportError('');
    setFromPublished(false);
  }
  function open(next, source = data) {
    clearImport();
    setImportKey(k => k+1);
    setPending({});
    setId(next);
    const saved = source.versions.find(v => v.id === next);
    setTitle(saved?.title || '');
    setIntake(saved?.cohort ? {cohort:saved.cohort,season:saved.season,entryYear:saved.entryYear} : null);
    setItems(next ? source.items.filter(i => i.version === next) : []);
  }
  useEffect(() => {
    if (selection?.major === major) open(selection.id);
  }, [selection]);
  useEffect(() => {
    if (!pendingFile || consumedSeqRef.current === pendingFile.seq) return;
    consumedSeqRef.current = pendingFile.seq;
    const { file } = pendingFile;
    if (unfinished) {
      setImportError('Add or clear the unfinished course rows before importing.');
      onExcelConsumed?.();
      return;
    }
    const runId = ++importRunRef.current;
    const switchedFromLocked = locked || editingPublished;
    if (id === null) setId(0);
    if (switchedFromLocked) {
      setPending({});
      setId(0);
      setTitle('');
      setIntake(null);
      setItems([]);
      setImportKey(k => k+1);
    }
    setFromPublished(switchedFromLocked);
    setImportError('');
    setImportRows([]);
    setImportBusy(true);
    setReview(true);
    (async () => {
      try {
        if (file.size > 5*1024*1024) throw new Error('Choose an .xlsx file up to 5 MB.');
        const parsedIntake = parseIntake(file.name);
        const rows = await readRows(await file.arrayBuffer());
        if (!mountedRef.current || importRunRef.current !== runId) return;
        setImportIntake(parsedIntake);
        setImportRows(rows);
      } catch (e) {
        if (!mountedRef.current || importRunRef.current !== runId) return;
        setImportError(e.message);
        setReview(false);
        setFromPublished(false);
      } finally {
        if (mountedRef.current && importRunRef.current === runId) {
          setImportBusy(false);
          onExcelConsumed?.();
        }
      }
    })();
  }, [pendingFile]);
  async function save(publish) {
    const action = existing ? 'Replace "' + existing.title + '" for ' : 'Create intake ';
    if (editingPublished && !await ask({
      title: 'Update published version?', confirmLabel: 'Save changes',
      message: 'Changes take effect immediately for every intake using this version.',
    })) return;
    if (!editingPublished && publish && !await ask({
      title: 'Publish curriculum?', confirmLabel: 'Publish',
      message: intake ? action + intakeLabel(intake) + ' and publish?' : 'Publish this version?',
    })) return;
    run(() => api.saveVersion(major,{ id: id || null, title, intake, expectedIntakeId:existing?.id, expectedVersionId:existing?.curriculumId, items: items.map(({subjectId,semesterId,elective,code,name,description}) =>
      ({subjectId,semesterId,elective:!!elective,code,name,description})), publish, editingPublished }),
      editingPublished ? 'Version updated.' : publish ? 'Version published.' : 'Draft saved.', open);
  }
  if (id === null) return <div className="cu-section-stack">
    <div className="cu-action-bar">
      <h3>Versions</h3>
      <button className="cu-main" onClick={() => open(0)}>+ Add Version</button>
    </div>
    {!data.versions.length ? <p className="cu-empty">No versions yet.</p> :
      <div className="cu-table-wrap">
        <table className="cu-table cu-versions">
          <thead><tr><th>Version name</th><th>Status</th><th>Courses</th><th>Intakes</th><th className="cu-col-right">Actions</th></tr></thead>
          <tbody>{data.versions.map(v => {
            const linked = data.intakes.filter(i => i.curriculumId === v.id).length;
            return <tr key={v.id}>
              <td className="cu-cell-strong">{v.title}</td>
              <td><span className={'cu-pill is-'+v.status.toLowerCase()}>{v.status}</span></td>
              <td>{data.items.filter(i => i.version === v.id).length}</td>
              <td>{linked}</td>
              <td className="cu-col-right"><div className="cu-version-actions">
                <button onClick={() => open(v.id)}>{v.status === 'ARCHIVED' ? 'View' : 'Edit version'}</button>
                <button className="cu-btn-danger" disabled={!!linked} title={linked ? 'Reassign or delete linked intakes first.' : undefined}
                  onClick={async () => {
                    if (await ask({ title:'Delete version?', message:'Delete “'+v.title+'” and its course placements? Library courses will be kept.', confirmLabel:'Delete', danger:true }))
                      run(() => api.deleteVersion(v.id),'Version deleted.');
                  }}>Delete</button>
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
  </div>;
  return <div className="cu-section-stack">
    <div className="cu-panel">
      <div className="cu-version-grid">
        <div className="cu-btn-group">
          <button disabled={review} onClick={() => open(null)}>← Versions</button>
          <h3>{!id ? 'Add Version' : locked ? 'View version' : 'Edit version'}</h3>
        </div>
        <label className="cu-field">
          <span>Version name</span>
          <input aria-label="Version name" maxLength={120} placeholder="e.g. SE K20 Curriculum" value={title} disabled={!!locked} onChange={e => setTitle(e.target.value)} />
        </label>
      </div>
      <div className="cu-action-bar">
        <div className="cu-meta-line">
          <span className="cu-pill">{items.length} courses</span>
          {version && <span className={`cu-pill is-${version.status.toLowerCase()}`}>{version.status}</span>}
          <span className="cu-muted">{locked ? 'Make a copy to edit an archived version.' : editingPublished ? 'Changes apply to all linked intakes.' : 'Save before switching majors or versions. Saving a draft also creates new courses in the library.'}</span>
        </div>
        <div className="cu-btn-group">
          {!!id && <button disabled={review} onClick={() => { setId(0); setTitle(title + ' (copy)'); }}>Make a copy</button>}
          {!locked && !review && <>
            {!id && !items.length && !!data.template.length &&
              <button onClick={() => setItems(data.template)}>Load major courses ({data.template.length})</button>}
            {!editingPublished && <button disabled={unfinished || !title.trim()} onClick={() => save(false)}>Save draft</button>}
            <button className="cu-main" disabled={unfinished || !title.trim() || !items.length} onClick={() => save(true)}>{editingPublished ? 'Save changes' : 'Publish'}</button>
          </>}
          {!review && version?.status === 'DRAFT' && <button className="cu-btn-danger" onClick={async () => {
            if (await ask({
              title: 'Discard draft?', confirmLabel: 'Discard', danger: true,
              message: 'Discard this draft and its course placements?',
            }))
              run(() => api.discardDraft(id),'Draft discarded.', (_,next) => open(null,next));
          }}>Discard draft</button>}
          {version?.status === 'PUBLISHED' && <button onClick={async () => {
            if (await ask({
              title: 'Archive curriculum?', confirmLabel: 'Archive',
              message: 'Archive this version? Existing intakes will keep access.',
            }))
              run(() => api.archiveVersion(id),'Version archived.', (_,next) => open(null,next));
          }}>Archive</button>}
        </div>
      </div>
      {unfinished && <p className="cu-status" role="status">Add or clear the unfinished course rows before saving.</p>}
      {!review && intake && <p className="cu-note">Intake on publish: <b>{intakeLabel(intake)}</b>{existing && ' · Currently assigned to ' + existing.title}</p>}
    </div>
    <CourseImport terms={terms} courses={data.courses} items={items} intake={importIntake}
      rows={importRows} error={importError} busy={importBusy} fromPublished={fromPublished}
      onDismissError={() => setImportError('')}
      onCancel={clearImport}
      onApply={(list,target) => {
        setItems(list);
        setIntake(target);
        if (!title.trim()) setTitle(intakeLabel(target));
        clearImport();
      }} />
    {!locked && !review && <SemesterForm terms={data.terms} major={major} run={run} />}
    <fieldset disabled={review} className="cu-terms-list">
      <SemesterEditor key={importKey} terms={terms} courses={data.courses} items={items} setItems={setItems}
        pending={pending} setPending={setPending} locked={!!locked} />
    </fieldset>
  </div>;
}

function Intakes({ data, major, run, viewVersion }) {
  const ask = useConfirm();
  const [cohort, setCohort] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [season, setSeason] = useState('Spring');
  const [version, setVersion] = useState('');
  const [editingId,setEditingId] = useState(null);
  const formRef = useRef(null);
  const editing = data.intakes.find(i => i.id === editingId);
  const locked = editing && (editing.hasPlans || data.students.some(s => s.intakeId === editing.id));
  function edit(i) {
    setEditingId(i?.id ?? null);
    setCohort(i?.cohort ?? '');
    setYear(i?.entryYear ?? new Date().getFullYear());
    setSeason(i?.season ?? 'Spring');
    setVersion(i ? String(i.curriculumId) : '');
    if (i) formRef.current?.querySelector('input')?.focus();
  }
  const published = data.versions.filter(v => v.status === 'PUBLISHED');
  const previous = previousIntake(data.intakes,{cohort,entryYear:year,season});
  const inherited = published.find(v => v.id === previous?.curriculumId);
  const selected = version || (!editing && inherited?.id);
  return <div className="cu-section-stack">
    <div className="cu-top">
      <div>
        <h3>Intakes</h3>
        <p className="cu-muted">Assign published curriculum versions to entry cohorts.</p>
      </div>
    </div>
    {!published.length ? (
      <div className="cu-empty-banner">
        <div>
          <strong>Publish a version before creating an intake.</strong>
          <p className="cu-muted">Each intake must be linked to a published curriculum version for this major.</p>
        </div>
        <button type="button" className="cu-main" onClick={() => viewVersion(0)}>Go to Versions</button>
      </div>
    ) : null}
    {editing && <div className="cu-action-bar"><h3>Edit intake</h3>
      <button onClick={() => edit(null)}>Cancel</button>
    </div>}
    <form ref={formRef} className="cu-intake-form" onSubmit={e => {
      e.preventDefault();
      const payload = {cohort:cohort.trim(),entryYear:+year,season,curriculumId:+selected};
      if (editing) run(() => api.updateIntake(major,editing.id,payload),'Intake updated.',() => edit(null));
      else run(() => api.createIntake(major,payload),'Intake created.',() => edit(null));
    }}>
      <label className="cu-field">
        <span>Cohort</span>
        <input required maxLength={40} placeholder="e.g. K20" aria-label="Cohort" value={cohort} onChange={e => setCohort(e.target.value)} />
      </label>
      <label className="cu-field">
        <span>Entry year</span>
        <input required type="number" min="1900" max="2200" aria-label="Entry year" value={year} onChange={e => setYear(e.target.value)} />
      </label>
      <label className="cu-field">
        <span>Entry term</span>
        <select aria-label="Entry term" value={season} onChange={e => setSeason(e.target.value)}>
          {['Spring','Summer','Fall'].map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label className="cu-field">
        <span>Curriculum version</span>
        <select required={!!editing || !inherited} disabled={!!locked} aria-label="Published version" value={version} onChange={e => setVersion(e.target.value)}>
          {!editing && <option value="">{inherited ? 'Previous intake · '+inherited.title : 'Choose version'}</option>}
          {editing && !published.some(v => v.id === editing.curriculumId) && <option value={editing.curriculumId}>{editing.title} (archived)</option>}
          {published.map(v => <option key={v.id} value={v.id}>{v.title}</option>)}
        </select>
      </label>
      <button className="cu-main cu-submit" disabled={!cohort.trim() || !selected}>{editing ? 'Save changes' : 'Create intake'}</button>
    </form>
    {locked && <p className="cu-note">The curriculum version is locked because this intake has students or saved plans.</p>}
    {!editing && !!published.length && !version && (
      <p className="cu-note">{inherited ? 'Using the curriculum from '+intakeLabel(previous) : 'No unique published version from the previous intake. Choose a version.'}</p>
    )}
    {data.intakes.length ? (
      <div className="cu-table-wrap">
        <table className="cu-table cu-intakes">
          <thead>
            <tr>
              <th>Intake</th>
              <th>Curriculum</th>
              <th>Students</th>
              <th className="cu-col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.intakes.map(i => {
              const studentCount = data.students.filter(s => s.intakeId === i.id).length;
              return (
                <tr key={i.id}>
                  <td className="cu-cell-strong">{i.cohort} · {i.season} {i.entryYear}</td>
                  <td className="cu-muted">{i.title}</td>
                  <td className="cu-num">{studentCount} {studentCount === 1 ? 'student' : 'students'}</td>
                  <td className="cu-col-right">
                    <div className="cu-row-actions">
                      <button type="button" onClick={() => viewVersion(i.curriculumId)}>View curriculum →</button>
                      <button type="button" onClick={() => edit(i)}>Edit</button>
                      <button type="button" className="cu-btn-danger" disabled={!!studentCount || !!i.hasPlans}
                        onClick={async () => {
                          if (await ask({title:'Delete intake?',message:'Delete '+intakeLabel(i)+'?',confirmLabel:'Delete',danger:true}))
                            run(() => api.deleteIntake(i.id),'Intake deleted.',() => { if (editingId === i.id) edit(null); });
                        }}>Delete</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    ) : published.length > 0 && (
      <div className="cu-empty">
        <p>No intakes created for this major yet. Use the form above to add one.</p>
      </div>
    )}
  </div>;
}

function Students({ data, run }) {
  const [query,setQuery] = useState('');
  const [id,setId] = useState(null);
  const [page,setPage] = useState(0);
  const filter = query.trim().toLowerCase();
  const students = data.students.filter(s => (s.name+' '+s.email).toLowerCase().includes(filter));
  const intakes = new Map(data.intakes.map(i => [i.id,i]));
  const terms = new Map(data.terms.map(t => [t.id,t.name]));
  const pageSize = 10;
  const pages = Math.ceil(students.length/pageSize);
  function go(next) { setId(null); setPage(next); }
  return <div className="cu-section-stack">
    <div className="cu-top">
      <div>
        <h3>Students ({students.length})</h3>
        <p className="cu-muted">Students choose their intake and current semester at registration or in Profile.</p>
      </div>
      <input type="search" aria-label="Search students" placeholder="Search name or email" value={query}
        onChange={e => { setQuery(e.target.value); go(0); }} />
    </div>
    {!students.length ? (
      <div className="cu-empty">
        <p>{filter ? 'No matching students.' : 'No students in this major yet.'}</p>
      </div>
    ) : (
      <div className="cu-table-wrap">
        <div className="cu-student-head" aria-hidden="true">
          <span>Student</span>
          <span>Entry intake</span>
          <span>Curriculum</span>
          <span>Current semester</span>
          <span className="cu-col-right">Actions</span>
        </div>
        {students.slice(page*pageSize,(page+1)*pageSize).map(student => {
          const intake = intakes.get(student.intakeId);
          const expanded = id===student.id;
          return <section key={student.id} className={`cu-student-row${expanded ? ' is-open' : ''}`}>
            <div className="cu-student">
              <span><strong>{student.name}</strong><small>{student.email}</small></span>
              <span><small className="cu-mobile-label">Entry intake</small>{intake ? [intake.cohort,intake.season,intake.entryYear].join(' ') : 'Not selected'}</span>
              <span><small className="cu-mobile-label">Curriculum</small>{intake?.title ?? '—'}</span>
              <span><small className="cu-mobile-label">Current semester</small>{terms.get(student.currentSemesterId) ?? (intake ? 'All semesters' : '—')}</span>
              <button aria-expanded={expanded} aria-label={'Actions for '+student.name}
                onClick={() => setId(expanded ? null : student.id)}>{expanded ? 'Close' : 'Actions'}</button>
            </div>
            {expanded && <StudentActions student={student} intake={intake} data={data} run={run} close={() => setId(null)} />}
          </section>;
        })}
      </div>
    )}
    {pages>1 && <div className="cu-pagination">
      <button disabled={!page} onClick={() => go(page-1)}>Previous</button>
      {page+1} / {pages}
      <button disabled={page+1>=pages} onClick={() => go(page+1)}>Next</button>
    </div>}
  </div>;
}

function StudentActions({student,intake,data,run,close}) {
  const [next,setNext] = useState(student.intakeId ?? '');
  const changed = next !== (student.intakeId ?? '');
  return <div className="cu-actions">
    <div className="cu-top"><h3>Manage intake</h3></div>
    {data.intakes.length ? <form className="cu-bar" onSubmit={e => {
      e.preventDefault();
      if (changed) run(() => api.assignIntake(student.id,next || null),'Intake updated.',close);
    }}>
      <select aria-label="Assigned intake" value={next} onChange={e => setNext(+e.target.value || '')}>
        <option value="">Not assigned</option>{data.intakes.map(intakeOption)}
      </select>
      <button className="cu-main" disabled={!changed}>Save intake</button>
      <button type="button" onClick={close}>Cancel</button>
    </form> : <p>No intakes available for this major.</p>}
    {changed && <p>Saving a different intake resets the current semester. The student can choose it again in Profile.</p>}
    {!changed && intake && <Adjustments student={student} intake={intake} data={data} run={run} />}
  </div>;
}


function Adjustments({student,intake,data,run}) {
  const [kind,setKind] = useState('EXEMPT');
  const [subject,setSubject] = useState('');
  const [target,setTarget] = useState('');
  const items = data.items.filter(i => i.version === intake.curriculumId);
  const ids = new Set(items.map(i => i.subjectId));
  const changes = data.adjustments.filter(a => a.userId === student.id);
  const code = id => data.courses.find(c => c.id === id)?.code;
  function change(subjectId, action) {
    run(() => api.adjustStudyPlan(student.id,{
      intakeId:intake.id, subjectId, kind:action,
      semesterId:action==='RETAKE' ? +target : null,
      replacementId:action==='TRANSFER' ? +target : null,
    }), 'Personal plan updated.');
  }
  return <>
    <h3>Personal adjustments</h3>
    <p>Exempt courses stay visible for reference. Retakes move to the chosen semester. Transfers replace one course in this plan.</p>
    <form className="cu-bar" onSubmit={e => {e.preventDefault(); change(+subject,kind);}}>
      <select required aria-label="Original course" value={subject} onChange={e => setSubject(e.target.value)}>
        <option value="">Select course</option>{data.courses.filter(c => ids.has(c.id)).map(courseOption)}
      </select>
      <select aria-label="Adjustment" value={kind} onChange={e => {setKind(e.target.value);setTarget('');}}>
        <option value="EXEMPT">Exempt</option><option value="RETAKE">Retake</option><option value="TRANSFER">Substitute</option>
      </select>
      {kind !== 'EXEMPT' && <select required aria-label="Destination" value={target} onChange={e => setTarget(e.target.value)}>
        <option value="">Choose destination</option>
        {kind === 'RETAKE' ? data.terms.map(option) : data.courses.filter(c => !ids.has(c.id)).map(courseOption)}
      </select>}
      <button className="cu-main">Apply</button>
    </form>
    {changes.map(a => <div className="cu-row" key={a.subjectId}>
      <span>{code(a.subjectId)} · {a.kind} {code(a.replacementId) || data.terms.find(t => t.id === a.semesterId)?.name}</span>
      <button onClick={() => change(a.subjectId,'RESET')}>Restore</button>
    </div>)}
  </>;
}
