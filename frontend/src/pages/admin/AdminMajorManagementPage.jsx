import { useState, useEffect } from 'react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import Curricula from '../../components/admin/Curricula';
import AdminMetricCard from '../../components/admin/AdminMetricCard';
import { GraduationCap, CalendarDays, BookOpen, Files, Plus, Pencil, Trash2 } from 'lucide-react';
import AdminTable from '../../components/admin/AdminTable';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminService } from '../../services/adminService';

const ITEMS_PER_PAGE = 8;
const EMPTY_MAJOR_FORM = { name: '', description: '' };

function formatDateTime(value) {
  if (!value) return 'Not updated';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminMajorManagementPage() {
  const [params,setParams] = useSearchParams();
  const navigate = useNavigate();
  const [majors, setMajors] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  // Modals
  const [createModal, setCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_MAJOR_FORM);
  const [editMajor, setEditMajor] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_MAJOR_FORM);
  const [deleteMajor, setDeleteMajor] = useState(null);

  // View Semesters Modal
  const [viewMajor, setViewMajor] = useState(null);
  const [majorSemesters, setMajorSemesters] = useState([]);
  const [loadingSemesters, setLoadingSemesters] = useState(false);

  const loadMajors = async () => {
    try {
      setIsLoading(true);
      setError('');
      const data = await adminService.getMajors();
      setMajors(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load majors.');
      setMajors([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMajors();
  }, []);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (createModal || editMajor || deleteMajor || viewMajor) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [createModal, editMajor, deleteMajor, viewMajor]);

  // Filtered & Paginated majors
  const filteredMajors = majors.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.description && m.description.toLowerCase().includes(search.toLowerCase()))
  );

  const totalItems = filteredMajors.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedMajors = filteredMajors.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const getPageNums = () => {
    const arr = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= safePage - 1 && i <= safePage + 1)) {
        arr.push(i);
      } else if (arr[arr.length - 1] !== '...') {
        arr.push('...');
      }
    }
    return arr;
  };
  const pageNums = getPageNums();

  // Statistics
  const totalSemesters = majors.reduce((sum, m) => sum + Number(m.semesters || 0), 0);
  const totalSubjects = majors.reduce((sum, m) => sum + Number(m.subjects || 0), 0);
  const totalDocs = majors.reduce((sum, m) => sum + Number(m.docs || 0), 0);

  // Handlers
  const handleOpenCreate = () => {
    setCreateForm(EMPTY_MAJOR_FORM);
    setError('');
    setCreateModal(true);
  };

  const handleCreateMajor = async () => {
    if (!createForm.name.trim()) return;
    try {
      setIsSaving(true);
      setError('');
      await adminService.createMajor(createForm);
      setCreateModal(false);
      setCreateForm(EMPTY_MAJOR_FORM);
      await loadMajors();
    } catch (err) {
      setError(err.message || 'Failed to create major.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenEdit = (major) => {
    setError('');
    setEditMajor(major);
    setEditForm({
      name: major.name || '',
      description: major.description || '',
    });
  };

  const handleUpdateMajor = async () => {
    if (!editForm.name.trim() || !editMajor) return;
    try {
      setIsSaving(true);
      setError('');
      await adminService.updateMajor(editMajor.id, editForm);
      setEditMajor(null);
      setEditForm(EMPTY_MAJOR_FORM);
      await loadMajors();
    } catch (err) {
      setError(err.message || 'Failed to update major.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenDelete = (major) => {
    setError('');
    setDeleteMajor(major);
  };

  const handleDeleteMajor = async () => {
    if (!deleteMajor) return;
    try {
      setIsSaving(true);
      setError('');
      await adminService.deleteMajor(deleteMajor.id);
      setDeleteMajor(null);
      await loadMajors();
    } catch (err) {
      setError(err.message || 'Failed to delete major.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenViewSemesters = async (major) => {
    setViewMajor(major);
    setMajorSemesters([]);
    setLoadingSemesters(true);
    try {
      const data = await adminService.getSemestersByMajor(major.id);
      setMajorSemesters(Array.isArray(data) ? data : []);
    } catch (err) {
      setMajorSemesters([]);
    } finally {
      setLoadingSemesters(false);
    }
  };

  if (params.has('curricula')) return <div className="admin-page">
    <Curricula majors={majors} fromMajor close={() => {
      setParams({});
      loadMajors();
    }} />
  </div>;

  return (
    <div className="admin-page">
      <AdminPageHeader title="Major Management"
        description="Manage majors, semesters, courses, and study materials.">
        <button className="admin-primary" type="button" onClick={handleOpenCreate}>
          <Plus size={16} /> Create Major
        </button>
      </AdminPageHeader>

      <div className="admin-metrics">
        <AdminMetricCard label="Total Majors" value={majors.length} icon={GraduationCap} />
        <AdminMetricCard label="Total Semesters" value={totalSemesters} icon={CalendarDays} tone="blue" to="/admin/library" />
        <AdminMetricCard label="Total Courses" value={totalSubjects} icon={BookOpen} tone="green" to="/admin/library" />
        <AdminMetricCard label="Total Documents" value={totalDocs} icon={Files} tone="orange" to="/admin/documents" />
      </div>

      <div className="lib-table-card">
        <div className="lib-actions-row">
          <div className="lib-search-wrapper">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="lib-search-icon">
              <circle cx="11" cy="11" r="8" stroke="#8c8a9e" strokeWidth="2" />
              <path d="m21 21-4.35-4.35" stroke="#8c8a9e" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              placeholder="Search major by name or description..."
              className="lib-search-input"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        {error && (
          <p className="error-message table-error">
            {error}
          </p>
        )}
        <AdminTable className="lib-table">
          <thead>
            <tr>
              <th>MAJOR NAME</th>
              <th>DESCRIPTION</th>
              <th style={{ textAlign: 'center' }}>SEMESTERS</th>
              <th style={{ textAlign: 'center' }}>COURSES</th>
              <th style={{ textAlign: 'center' }}>DOCS</th>
              <th>CREATED AT</th>
              <th style={{ textAlign: 'right' }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--dark-muted, #8c8a9e)' }}>
                  Loading majors from database...
                </td>
              </tr>
            ) : pagedMajors.map((row) => (
              <tr key={row.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '8px',
                        background: 'var(--dark-selected, #eef2ff)',
                        color: 'var(--dark-accent, #6366f1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                        <path d="M6 12v5c3 3 9 3 12 0v-5" />
                      </svg>
                    </div>
                    <div>
                      <div className="lib-row-name" style={{ fontWeight: 600 }}>{row.name}</div>
                      <button type="button" style={{color:'var(--dark-accent, #4f46e5)',fontSize:13,cursor:'pointer'}}
                        onClick={() => setParams({majorId:String(row.id),curricula:'intakes'})}>Intakes & curricula →</button>
                      <div style={{ fontSize: '11px', color: 'var(--dark-muted, #9ca3af)' }}>ID: #{row.id}</div>
                    </div>
                  </div>
                </td>
                <td className="lib-row-muted" style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {row.description || '—'}
                </td>
                <td style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    onClick={() => handleOpenViewSemesters(row)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 9px',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: 600,
                      background: Number(row.semesters || 0) > 0 ? 'var(--dark-selected, #e0e7ff)' : 'var(--dark-inset, #f3f4f6)',
                      color: Number(row.semesters || 0) > 0 ? 'var(--dark-accent, #4338ca)' : 'var(--dark-muted, #6b7280)',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                    title="View semesters under this major"
                  >
                    <span>{row.semesters || 0}</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </td>
                <td style={{ textAlign: 'center' }}>
                  <span className="lib-row-muted" style={{ fontWeight: 500 }}>
                    {row.subjects || 0}
                  </span>
                </td>
                <td style={{ textAlign: 'center' }}>
                  <span className="lib-row-muted" style={{ fontWeight: 500 }}>
                    {row.docs || 0}
                  </span>
                </td>
                <td className="lib-row-muted">{formatDateTime(row.createdAt)}</td>
                <td style={{ textAlign: 'right' }}>
                  <div className="user-actions-cell">
                    <button type="button" className="action-btn" title="View Semesters" onClick={() => handleOpenViewSemesters(row)}>
                      <BookOpen size={17} />
                    </button>
                    <button type="button" className="action-btn" title="Edit" onClick={() => handleOpenEdit(row)}>
                      <Pencil size={17} />
                    </button>
                    <button type="button" className="action-btn action-delete" title="Delete" onClick={() => handleOpenDelete(row)}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!isLoading && filteredMajors.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--dark-muted, #8c8a9e)' }}>
                  {search ? `No majors found matching "${search}"` : 'No majors created yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </AdminTable>

        {/* Pagination */}
        <div className="lib-pagination">
          <span className="lib-pagination-info">
            Showing {totalItems === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1} to{' '}
            {Math.min(safePage * ITEMS_PER_PAGE, totalItems)} of <strong>{totalItems}</strong> majors
          </span>
          <div className="lib-pagination-controls">
            <button
              className="lib-page-btn"
              type="button"
              disabled={safePage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            {pageNums.map((p, i) =>
              p === '...' ? (
                <span key={'ellipsis-' + i} className="lib-page-ellipsis">
                  ...
                </span>
              ) : (
                <button
                  key={p}
                  className={`lib-page-num${safePage === p ? ' active' : ''}`}
                  type="button"
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              )
            )}
            <button
              className="lib-page-btn"
              type="button"
              disabled={safePage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ── CREATE MAJOR MODAL ────────────────────────────────────── */}
      {createModal && (
        <div className="lib-modal-overlay" onClick={() => setCreateModal(false)}>
          <div className="lib-modal-card lib-modal-edit" onClick={(e) => e.stopPropagation()}>
            <h2 className="lib-modal-title">Create Major</h2>
            <p className="lib-modal-subtitle">
              Create a new academic major for organizing semesters and subjects.
            </p>
            <div className="lib-modal-divider" />
            {error && <p className="error-message">{error}</p>}
            <div className="lib-form-group">
              <label className="lib-form-label">Major Name *</label>
              <input
                className="lib-form-input"
                type="text"
                placeholder="e.g. Software Engineering, Graphic Design"
                value={createForm.name}
                onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                autoFocus
              />
            </div>
            <div className="lib-form-group">
              <label className="lib-form-label">Description (Optional)</label>
              <textarea
                className="lib-form-textarea"
                rows={3}
                placeholder="Brief description of the major..."
                value={createForm.description}
                onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="lib-modal-divider" />
            <div className="lib-modal-footer">
              <button
                className="lib-modal-cancel-btn"
                type="button"
                onClick={() => setCreateModal(false)}
              >
                Cancel
              </button>
              <button
                className="lib-modal-save-btn"
                type="button"
                onClick={handleCreateMajor}
                disabled={isSaving || !createForm.name.trim()}
              >
                {isSaving ? 'Creating...' : 'Create Major'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT MAJOR MODAL ──────────────────────────────────────── */}
      {editMajor && (
        <div className="lib-modal-overlay" onClick={() => setEditMajor(null)}>
          <div className="lib-modal-card lib-modal-edit" onClick={(e) => e.stopPropagation()}>
            <h2 className="lib-modal-title">Edit Major</h2>
            <p className="lib-modal-subtitle">
              Update the name and description for <strong>{editMajor.name}</strong>.
            </p>
            <div className="lib-modal-divider" />
            {error && <p className="error-message">{error}</p>}
            <div className="lib-form-group">
              <label className="lib-form-label">Major Name *</label>
              <input
                className="lib-form-input"
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                autoFocus
              />
            </div>
            <div className="lib-form-group">
              <label className="lib-form-label">Description (Optional)</label>
              <textarea
                className="lib-form-textarea"
                rows={3}
                value={editForm.description}
                onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="lib-modal-divider" />
            <div className="lib-modal-footer">
              <button
                className="lib-modal-cancel-btn"
                type="button"
                onClick={() => setEditMajor(null)}
              >
                Cancel
              </button>
              <button
                className="lib-modal-save-btn"
                type="button"
                onClick={handleUpdateMajor}
                disabled={isSaving || !editForm.name.trim()}
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── DELETE MAJOR MODAL ────────────────────────────────────── */}
      {deleteMajor && (
        <div className="lib-modal-overlay" onClick={() => setDeleteMajor(null)}>
          <div className="lib-modal-card lib-modal-delete" onClick={(e) => e.stopPropagation()}>
            <div className="lib-delete-icon-wrap">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
                  fill="#fee2e2"
                  stroke="#ef4444"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <line x1="12" y1="9" x2="12" y2="13" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
                <circle cx="12" cy="17" r="1" fill="#ef4444" />
              </svg>
            </div>
            <div className="lib-delete-content">
              <h2 className="lib-delete-title">Delete Major?</h2>
              <p className="lib-delete-body">
                Are you sure you want to delete <strong>{deleteMajor.name}</strong>?
                {Number(deleteMajor.semesters || 0) > 0 && (
                  <span style={{ display: 'block', marginTop: 8, color: 'var(--dark-danger, #dc2626)', fontWeight: 500 }}>
                    ⚠️ This major contains {deleteMajor.semesters} semester(s), {deleteMajor.subjects || 0} course(s), and {deleteMajor.docs || 0} document(s). Deleting it will permanently remove all associated records.
                  </span>
                )}
              </p>
            </div>
            <div className="lib-modal-divider" />
            <div className="lib-modal-footer">
              <button
                className="lib-modal-cancel-btn"
                type="button"
                onClick={() => setDeleteMajor(null)}
              >
                Keep Major
              </button>
              <button
                className="lib-modal-delete-btn"
                type="button"
                onClick={handleDeleteMajor}
                disabled={isSaving}
              >
                {isSaving ? 'Deleting...' : 'Delete Major'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW SEMESTERS MODAL ──────────────────────────────────── */}
      {viewMajor && (
        <div className="lib-modal-overlay" onClick={() => setViewMajor(null)}>
          <div
            className="lib-modal-card lib-modal-edit"
            style={{ maxWidth: '600px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 className="lib-modal-title">{viewMajor.name} — Semesters</h2>
                <p className="lib-modal-subtitle">
                  {viewMajor.description || 'Academic semesters configured under this major.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMajor(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '15px',
                  cursor: 'pointer',
                  color: 'var(--dark-muted, #9ca3af)',
                  padding: '4px',
                }}
              >
                ✕
              </button>
            </div>

            <div className="lib-modal-divider" />

            {loadingSemesters ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--dark-muted, #6b7280)' }}>
                Loading semesters...
              </div>
            ) : majorSemesters.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--dark-muted, #9ca3af)' }}>
                No semesters found for this major yet.
              </div>
            ) : (
              <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {majorSemesters.map((sem) => (
                  <div
                    key={sem.id || sem.semesterId}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      background: 'var(--dark-inset, #f9fafb)',
                      border: '1px solid var(--dark-border, #f3f4f6)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--dark-title, #1f2937)' }}>
                        {sem.name || sem.semesterName}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--dark-muted, #6b7280)' }}>
                        {sem.courses ?? sem.subjects ?? 0} course(s) &bull; {sem.docs ?? 0} doc(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMajor(null);
                        navigate(`/admin/library?majorId=${viewMajor.id}`);
                      }}
                      style={{
                        padding: '4px 10px',
                        fontSize: '12px',
                        fontWeight: 500,
                        color: 'var(--dark-accent, #6366f1)',
                        background: 'var(--dark-selected, #eef2ff)',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      Open in Library &rarr;
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="lib-modal-divider" style={{ marginTop: '16px' }} />

            <div className="lib-modal-footer">
              <button
                className="lib-modal-cancel-btn compact-close"
                type="button"
                onClick={() => setViewMajor(null)}
              >
                Close
              </button>
              <button
                className="lib-create-btn"
                type="button"
                onClick={() => {
                  setViewMajor(null);
                  navigate(`/admin/library?majorId=${viewMajor.id}`);
                }}
              >
                Go to Library Management
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
