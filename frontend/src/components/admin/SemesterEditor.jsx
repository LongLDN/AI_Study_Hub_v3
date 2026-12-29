import { useEffect, useId, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { termKey } from '../../utils/curriculumExcel';

const normalize = text => (text ?? '').trim().toUpperCase();
const empty = () => ({code:'',name:''});

export function SemesterForm({terms,major,run}) {
  const [value,setValue] = useState(null);
  const [createdId, setCreatedId] = useState(null);
  useEffect(() => {
    if (createdId == null) return;
    document.getElementById('cu-code-' + createdId)?.focus();
    setCreatedId(null);
  }, [createdId]);
  const used = new Set(terms.map(t => termKey(t.name)));
  let number = 1;
  while (used.has(String(number))) number++;
  const name = (value ?? 'Semester '+number).trim();
  const duplicate = used.has(termKey(name)) || termKey(name)==='OTHER';
  return <form className="cu-subcard cu-sem-form" onSubmit={e => {
    e.preventDefault();
    if (!name || duplicate) return;
    run(() => adminService.createSemesterForMajor(+major,{name}), 'Semester created.', created => {
      setValue(null);
      setCreatedId(created.id);
    });
  }}>
    <h3>Semesters</h3>
    <div className="cu-inline-controls">
      <input aria-label="Semester name" maxLength={100} placeholder="Semester name" value={value ?? 'Semester '+number}
        onChange={e => setValue(e.target.value)} />
      <button type="submit" className="cu-main" disabled={!name || duplicate}>+ Add semester</button>
      {duplicate && <span className="error-message cu-alert" role="alert">This semester already exists.</span>}
    </div>
  </form>;
}

export function SemesterEditor({terms,courses,items,setItems,pending,setPending,locked}) {
  const list = useId();
  const [moving,setMoving] = useState(null);
  const byId = new Map(courses.map(c => [c.id,c]));
  const byCode = new Map();
  for (const course of courses) {
    const code = normalize(course.code);
    byCode.set(code,byCode.has(code) ? null : course);
  }
  const used = new Set(items.map(i => normalize((byId.get(i.subjectId) ?? i).code)));
  function change(item,patch) {
    setItems(old => old.map(i => i===item ? {...i,...patch} : i));
  }
  return <>
    {!locked && <datalist id={list}>
      {courses.filter(c => c.code && !used.has(normalize(c.code))).map(c =>
        <option key={c.id} value={c.code}>{c.name}</option>)}
    </datalist>}
    {terms.map((term,index) => {
      const rows = items.filter(i => i.semesterId===term.id);
      if (locked && !rows.length) return null;
      const inputs = pending[term.id] ?? [empty(),empty()];
      function setRows(next) { setPending(old => ({...old,[term.id]:next})); }
      function edit(n,patch) { setRows(inputs.map((r,i) => i===n ? {...r,...patch} : r)); }
      const started = inputs.some(r => r.code.trim() || r.name.trim());
      return <SemesterPanel key={term.id} term={term} count={rows.length} started={started}
        initiallyOpen={index===0 || rows.length>0 || termKey(term.name)!=='OTHER'}>
        {!locked && <>
          {inputs.map((row,n) => {
            const code = normalize(row.code);
            const match = byCode.get(code);
            const name = match?.name ?? row.name.trim();
            const error = !code ? '' : used.has(code) ? 'Already in this curriculum' :
              match===null ? 'Multiple courses share this code' : '';
            function add(e) {
              e.preventDefault();
              if (!code || !name || error) return;
              setItems(old => [...old,{subjectId:match?.id ?? null,code,name,semesterId:term.id}]);
              edit(n,empty());
            }
            return <form className="cu-entry" key={n} onSubmit={add}>
              <input id={n===0 ? 'cu-code-'+term.id : undefined} aria-label={'Course code '+(n+1)} list={list} placeholder="Type or select code"
                autoComplete="off" maxLength={50} value={row.code}
                onChange={e => edit(n,{code:e.target.value})} />
              <input aria-label={'Course name '+(n+1)} placeholder="New course name" value={match?.name ?? row.name}
                readOnly={!!match} maxLength={255} onChange={e => edit(n,{name:e.target.value})} />
              <button type="submit" disabled={!code || !name || !!error}>Add course</button>
              <button type="button" aria-label="Clear row" onClick={() => inputs.length>2 ?
                setRows(inputs.filter((_,i) => i!==n)) : edit(n,empty())}><X size={16}/></button>
              {error && <span className="error-message" role="alert">{error}</span>}
            </form>;
          })}
          <button className="cu-extra" onClick={() => setRows([...inputs,empty()])}><Plus size={15}/> Add row</button>
        </>}
        {rows.map(item => {
          const course = byId.get(item.subjectId) ?? item;
          return <div key={item.subjectId ?? item.code} className="cu-row">
            <span><b>{course.code}</b> · {course.name}{!item.subjectId && ' · New'}</span>
            {!locked && terms.length > 1 && (moving === item ? <>
              <select aria-label={'Move '+course.code+' to semester'} value="" autoFocus
                onChange={e => { change(item,{semesterId:+e.target.value}); setMoving(null); }}>
                <option disabled value="">Choose semester</option>
                {terms.filter(t => t.id !== term.id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <button onClick={() => setMoving(null)}>Cancel</button>
            </> : <button onClick={() => setMoving(item)}>Move</button>)}
            {!locked && <button onClick={() => setItems(items.filter(i => i!==item))}>Remove</button>}
          </div>;
        })}
      </SemesterPanel>;
    })}
  </>;
}

function SemesterPanel({term,count,initiallyOpen,started,children}) {
  const [expanded,setExpanded] = useState(null);
  const open = expanded ?? (initiallyOpen || count>0);
  const body = useId();
  return <section className="cu-semester">
    <h3><button aria-expanded={open} aria-controls={body} onClick={() => setExpanded(!open)}>
      {term.name} · {count}{started && ' · Unfinished'}
      <ChevronDown size={18} aria-hidden="true"/>
    </button></h3>
    <div id={body} className="cu-content" hidden={!open}>{children}</div>
  </section>;
}
