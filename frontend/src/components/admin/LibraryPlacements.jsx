import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { adminService } from '../../services/adminService';
import AdminPageHeader from './AdminPageHeader';
import AdminTable from './AdminTable';

export default function LibraryPlacements({ onClose }) {
  const [catalog, setCatalog] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    adminService.getLibraryPlacements()
      .then(data => { if (active) setCatalog(data); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function save(row, manual) {
    setSaving(row.subjectId);
    setError('');
    setNotice('');
    try {
      await adminService.saveLibraryPlacement(row.subjectId, manual);
      const effective = manual ?? row.automatic;
      setCatalog(prev => ({
        ...prev,
        rows: prev.rows.map(item => item.subjectId === row.subjectId
          ? { ...item, manual, effective } : item),
      }));
      setNotice(row.code + ' saved in ' + effective + (manual ? ' (manual)' : ' (automatic)'));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  const options = Object.keys(catalog?.semesterIds ?? {});
  const rows = (catalog?.rows ?? []).filter(row =>
    (filter !== 'multiple' || Object.keys(row.votes).length > 1) &&
    (filter !== 'manual' || row.manual != null) &&
    (row.code + ' ' + row.name).toLowerCase().includes(query.trim().toLowerCase())
  );
  const selectStyle = { padding: '8px 10px', borderRadius: 8, border: '1px solid #94a3b880', background: 'inherit', color: 'inherit' };

  return (
    <div className="admin-page">
      <button className="lib-courses-back" type="button" disabled={saving != null} onClick={onClose}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Back to Semesters
      </button>

      <AdminPageHeader
        title="Course Placement"
        description="Choose one display semester for each course in the shared library (All Majors)."
      />

      <section className="lib-table-card">
        <div className="lib-actions-row">
          <div className="flex w-full flex-wrap items-center gap-2">
            <select className="cursor-pointer text-sm font-medium" style={selectStyle}
              aria-label="Filter placements" value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="all">All courses</option>
              <option value="multiple">Multiple semesters</option>
              <option value="manual">Manual placements</option>
            </select>
            {catalog && (
              <span className="rounded-full px-3 py-1 text-sm font-semibold tabular-nums"
                style={{ background: 'var(--dark-selected, #eeecff)', color: 'var(--dark-accent, #4338ca)' }}>
                {rows.length} {rows.length === 1 ? 'course' : 'courses'}
              </span>
            )}
          </div>
          <div className="relative w-full">
            <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" size={16}
              style={{ color: 'var(--admin-muted)' }} aria-hidden="true" />
            <input className="lib-search-input" type="search" aria-label="Find course"
              placeholder="Course code or name" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
        </div>
        <div style={{ padding: '12px 20px', fontSize: 12.5 }}>
          Each major counts once per semester. The earliest semester wins a tie.
          Changes save immediately and apply only to All Majors.
          <div role="status">{saving != null ? 'Saving…' : notice}</div>
          {error && <div className="error-message" role="alert">{error}</div>}
        </div>
        {!catalog && !error && <p className="p-5">Loading courses…</p>}
        {catalog && <AdminTable className="lib-table">
          <thead><tr>
            <th>Course</th><th>Majors per semester</th><th>Automatic</th><th>Placement</th><th>Shown in All Majors</th>
          </tr></thead>
          <tbody>
            {!rows.length && <tr><td colSpan={5}>No matching courses</td></tr>}
            {rows.map(row => (
              <tr key={row.subjectId}>
                <td><strong>{row.code}</strong><div style={{ maxWidth: 320, whiteSpace: 'normal' }}>{row.name}</div></td>
                <td>
                  <ul className="flex w-fit flex-col gap-1">
                    {Object.entries(row.votes).map(([name, count]) => (
                      <li key={name} className="flex items-center justify-between gap-3">
                        <span>{name}</span>
                        <span className="inline-flex min-w-6 items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums"
                          style={{ background: 'var(--dark-inset, #eef2f7)', color: 'var(--dark-title, #1e293b)' }}>
                          {count}
                        </span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td>{row.automatic}</td>
                <td>
                  <select style={selectStyle} aria-label={'Placement for ' + row.code}
                    value={row.manual ?? ''} disabled={saving != null}
                    onChange={e => save(row, e.target.value || null)}>
                    <option value="">Automatic</option>
                    {row.manual && !options.includes(row.manual) &&
                      <option disabled value={row.manual}>{row.manual} (unavailable)</option>}
                    {options.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
                </td>
                <td><strong>{row.effective}</strong></td>
              </tr>
            ))}
          </tbody>
        </AdminTable>}
      </section>
    </div>
  );
}
