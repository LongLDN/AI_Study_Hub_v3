import { useState, useEffect, useRef } from 'react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import AdminMetricCard from '../../components/admin/AdminMetricCard';
import { CalendarDays, FolderOpen, Files, Layers, Plus, Pencil, Trash2 } from 'lucide-react';
import AdminTable from '../../components/admin/AdminTable';
import Curricula from '../../components/admin/Curricula';
import LibraryPlacements from '../../components/admin/LibraryPlacements';
import { useSearchParams } from 'react-router-dom';
import { adminService } from '../../services/adminService';
import { API_BASE_URL as API_BASE } from '../../config/api';

const EMPTY_FORM = { name: '', majorId: '' };
const EMPTY_COURSE_FORM = { name: '', code: '', description: '', status: 'Active' };

function semesterOrder(name) {
  const match = String(name || '').match(/\d+/);
  return match ? parseInt(match[0], 10) : null;
}

function semesterGroupKey(name) {
  const num = semesterOrder(name);
  return num !== null ? `term-${num}` : `name-${String(name || '').trim().toLowerCase()}`;
}

function groupSemestersByTerm(semesters) {
  const map = new Map();
  for (const semester of semesters) {
    const key = semesterGroupKey(semester.name);
    const num = semesterOrder(semester.name);
    const displayName = num !== null ? `Semester ${num}` : semester.name;
    const storageNum = parseFloat(semester.storage) || 0;
    if (!map.has(key)) {
      map.set(key, {
        ...semester,
        key,
        name: displayName,
        createdAt: semester.createdAt || '',
        updatedAt: semester.updatedAt || null,
        courses: semester.courses,
        docs: semester.docs,
        storageMb: storageNum,
        storage: `${storageNum.toFixed(1)} MB`,
        semesterIds: [semester.id],
        isGrouped: false,
      });
    } else {
      const entry = map.get(key);
      entry.semesterIds.push(semester.id);
      entry.isGrouped = true;
      entry.courses += semester.courses;
      entry.docs += semester.docs;
      entry.storageMb += storageNum;
      entry.storage = `${entry.storageMb.toFixed(1)} MB`;
      if (semester.createdAt && (!entry.createdAt || semester.createdAt < entry.createdAt)) {
        entry.createdAt = semester.createdAt;
      }
      if (semester.updatedAt && (!entry.updatedAt || semester.updatedAt > entry.updatedAt)) {
        entry.updatedAt = semester.updatedAt;
      }
    }
  }
  return [...map.values()].sort((a, b) => {
    const numA = semesterOrder(a.name);
    const numB = semesterOrder(b.name);
    if (numA !== null && numB !== null) return numA - numB;
    if (numA !== null) return -1;
    if (numB !== null) return 1;
    return a.name.localeCompare(b.name, 'vi');
  });
}

async function fetchSemesterCourses(semester) {
  const ids = semester.semesterIds ?? [semester.id];
  const lists = await Promise.all(ids.map(id => adminService.getLibraryCourses(id)));
  const courses = lists.filter(Array.isArray).flat();
  if (!semester.isGrouped) return courses;

  // A shared course can appear in several majors in the same term.
  const byId = new Map(courses.map(course => [course.id, course]));
  return [...byId.values()].sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
}

// /library/semesters returns the course count as `courses`; /majors/{id}/semesters
// returns the same number as `subjects` and omits `storage`. Normalize both shapes
// so the stat cards and the table never read an undefined field.
function normalizeSemester(semester) {
  return {
    ...semester,
    courses: Number(semester.courses ?? semester.subjects ?? 0),
    docs: Number(semester.docs ?? 0),
  };
}

function formatDocumentSize(bytes) {
  const value = Number(bytes || 0);
  if (!value) return '0 KB';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  return (value / 1024 / 1024).toFixed(1) + ' MB';
}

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

function documentFileUrl(documentId, action) {
  return `${API_BASE}/documents/${documentId}/${action}`;
}

async function fetchDocumentBlob(documentId, action) {
  const token = localStorage.getItem('token');
  const response = await fetch(documentFileUrl(documentId, action), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || `Could not ${action} this document.`);
  }

  return response.blob();
}

function canEmbedPreview(type) {
  return ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'txt', 'md', 'csv', 'mp4'].includes(String(type || '').toLowerCase());
}

function LibraryManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMajorId = searchParams.get('majorId') || '';
  const pendingTermKeyRef = useRef(null);

  const [search, setSearch]         = useState('');
  const [page, setPage]             = useState(1);
  const [editSemester, setEditSemester]     = useState(null);
  const [deleteSemester, setDeleteSemester] = useState(null);
  const [createModal, setCreateModal]           = useState(false);
  const [createForm, setCreateForm]             = useState(EMPTY_FORM);
  const [selectedSemester, setSelectedSemester] = useState(null);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedCourseDocuments, setSelectedCourseDocuments] = useState([]);
  const [librarySemesters, setLibrarySemesters] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [createCourseModal, setCreateCourseModal] = useState(false);
  const [courseSemesterId, setCourseSemesterId] = useState('');
  const [createCourseForm, setCreateCourseForm] = useState(EMPTY_COURSE_FORM);
  const [editCourse, setEditCourse] = useState(null);
  const [editCourseForm, setEditCourseForm] = useState(EMPTY_COURSE_FORM);
  const [deleteCourse, setDeleteCourse] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [deleteDoc, setDeleteDoc] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [majors, setMajors] = useState([]);
  const [selectedMajorId, setSelectedMajorId] = useState(initialMajorId);
  const [showPlacements, setShowPlacements] = useState(false);
  const [error, setError] = useState('');

  const displaySemesters = selectedMajorId
    ? librarySemesters
        .map(s => ({ ...s, key: `sem-${s.id}`, semesterIds: [s.id], isGrouped: false }))
        .sort((a, b) => {
          const numA = semesterOrder(a.name);
          const numB = semesterOrder(b.name);
          if (numA !== null && numB !== null) return numA - numB;
          if (numA !== null) return -1;
          if (numB !== null) return 1;
          return a.name.localeCompare(b.name, 'vi');
        })
    : groupSemestersByTerm(librarySemesters);

  const courseSemesters = selectedSemester?.isGrouped
    ? librarySemesters.filter(semester => selectedSemester.semesterIds.includes(semester.id))
    : [];
  const targetCourseSemesterId = selectedSemester?.isGrouped
    ? courseSemesters.find(semester => String(semester.id) === courseSemesterId)?.id
    : selectedSemester?.id;
  const courseSemesterPicker = selectedSemester?.isGrouped && (
    <div className="lib-form-group">
      <label className="lib-form-label" htmlFor="course-target-semester">Target semester</label>
      <select id="course-target-semester" className="lib-form-input" value={courseSemesterId}
        onChange={event => setCourseSemesterId(event.target.value)} disabled={isSaving}>
        <option value="">Select a semester</option>
        {courseSemesters.map(semester => (
          <option key={semester.id} value={semester.id}>
            {semester.name} · {semester.majorName || 'Shared semester'}
          </option>
        ))}
      </select>
    </div>
  );

  const filtered = displaySemesters.filter(s => s.name.toLowerCase().includes(search.trim().toLowerCase()));

  const ITEMS_PER_PAGE = 12;
  const totalItems = selectedSemester ? selectedCourses.length : filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  
  const pagedItems = (selectedSemester ? selectedCourses : filtered).slice(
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

  const totalCourses = librarySemesters.reduce((sum, semester) => sum + semester.courses, 0);
  const totalDocs = librarySemesters.reduce((sum, semester) => sum + semester.docs, 0);
  const storageMb = librarySemesters.reduce((sum, semester) => sum + (parseFloat(semester.storage) || 0), 0);
  const storagePercent = Math.max(0, storageMb / (1024 * 1024) * 100);
  const storagePercentLabel = storagePercent > 0 && storagePercent < 0.01
    ? "<0.01%"
    : `${Number(storagePercent.toFixed(2))}%`;

  const loadMajors = async () => {
    try {
      const data = await adminService.getMajors();
      setMajors(Array.isArray(data) ? data : []);
    } catch (err) {
      // majors listing failure is non-critical
    }
  };

  const loadSemesters = async (majorId, keepTermKey = null) => {
    try {
      setIsLoading(true);
      setError('');
      let semesters;
      if (majorId) {
        semesters = await adminService.getSemestersByMajor(majorId);
      } else {
        semesters = await adminService.getLibrarySemesters();
      }
      const normalized = (Array.isArray(semesters) ? semesters : []).map(normalizeSemester);
      setLibrarySemesters(normalized);
      const grouped = majorId
        ? normalized.map(s => ({ ...s, key: `sem-${s.id}`, semesterIds: [s.id], isGrouped: false }))
        : groupSemestersByTerm(normalized);
      if (keepTermKey) {
        const match = grouped.find(s => semesterGroupKey(s.name) === keepTermKey) || null;
        if (match) {
          await loadCourses(match);
        } else {
          setSelectedSemester(null);
          setSelectedCourses([]);
        }
        return;
      }
      setSelectedSemester(current => {
        if (!current) return current;
        return grouped.find(s => (current.isGrouped ? s.key === current.key : s.id === current.id)) || null;
      });
    } catch (err) {
      setError(err.message || 'Failed to load semesters.');
      setLibrarySemesters([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectMajor = (majorId, preserveSemester = false) => {
    const keepTermKey = preserveSemester && selectedSemester ? semesterGroupKey(selectedSemester.name) : null;
    setSelectedMajorId(majorId);
    if (!keepTermKey) {
      setSelectedSemester(null);
      setSelectedCourses([]);
    }
    setSelectedCourse(null);
    setSelectedCourseDocuments([]);
    setCreateCourseModal(false);
    setPage(1);

    if (String(majorId || '') !== String(initialMajorId || '')) {
      pendingTermKeyRef.current = keepTermKey;
      setSearchParams(majorId ? { majorId } : {});
      return;
    }

    loadSemesters(majorId ? Number(majorId) : null, keepTermKey);
  };

  const loadCourses = async (semester) => {
    try {
      setLoadingCourses(true);
      setSelectedSemester(semester);
      setSelectedCourse(null);
      setSelectedCourseDocuments([]);
      setCreateCourseModal(false);
      setError('');
      const courses = await fetchSemesterCourses(semester);
      setSelectedCourses(courses);
    } catch (err) {
      setError(err.message);
      setSelectedCourses([]);
    } finally {
      setLoadingCourses(false);
    }
  };

  const loadCourseDocuments = async (course) => {
    try {
      setSelectedCourse(course);
      setError('');
      const documents = await adminService.getDocumentsBySubject(course.id);
      setSelectedCourseDocuments(Array.isArray(documents) ? documents : []);
    } catch (err) {
      setError(err.message);
      setSelectedCourseDocuments([]);
    }
  };

  useEffect(() => {
    loadMajors();
    const urlId = searchParams.get('majorId');
    setSelectedMajorId(urlId || '');
    const keepTermKey = pendingTermKeyRef.current;
    pendingTermKeyRef.current = null;
    loadSemesters(urlId ? Number(urlId) : null, keepTermKey);
  }, [initialMajorId, searchParams.has('curricula')]);

  // Prevent body scroll when any modal open
  useEffect(() => {
    if (editSemester || deleteSemester || createModal || createCourseModal || editCourse || deleteCourse || previewDoc || deleteDoc) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [editSemester, deleteSemester, createModal, createCourseModal, editCourse, deleteCourse, previewDoc, deleteDoc]);

  useEffect(() => {
    if (!previewDoc?.id || !canEmbedPreview(previewDoc.type || previewDoc.documentType)) {
      setPreviewUrl('');
      setPreviewError('');
      return undefined;
    }

    let objectUrl = '';
    let cancelled = false;
    setPreviewUrl('');
    setPreviewError('');

    fetchDocumentBlob(previewDoc.id, 'preview')
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch((err) => {
        if (!cancelled) setPreviewError(err.message || 'Could not preview this document.');
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewDoc?.id, previewDoc?.type, previewDoc?.documentType]);

  function openCreate() {
    setCreateForm({ name: '', majorId: selectedMajorId || '' });
    setCreateModal(true);
  }

  function openEdit(row) {
    setEditSemester({ ...row });
  }

  function openDelete(row) {
    setDeleteSemester(row);
  }

  async function handleCreateSemester() {
    try {
      setIsSaving(true);
      setError('');
      const targetMajorId = createForm.majorId ? Number(createForm.majorId) : (selectedMajorId ? Number(selectedMajorId) : null);
      await adminService.createSemesterForMajor(targetMajorId, { name: createForm.name.trim() });
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
      setCreateModal(false);
      setCreateForm(EMPTY_FORM);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUpdateSemester() {
    try {
      setIsSaving(true);
      setError('');
      await adminService.updateLibrarySemester(editSemester.id, { name: editSemester.name.trim() });
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
      setEditSemester(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSemester() {
    try {
      setIsSaving(true);
      setError('');
      await adminService.deleteLibrarySemester(deleteSemester.id);
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
      setDeleteSemester(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCreateCourse() {
    if (!targetCourseSemesterId || isSaving) return;
    try {
      setIsSaving(true);
      setError('');
      await adminService.createLibraryCourse(targetCourseSemesterId, createCourseForm);
      await loadCourses(selectedSemester);
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
      setCreateCourseModal(false);
      setCreateCourseForm(EMPTY_COURSE_FORM);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  function openEditCourse(course) {
    setError('');
    setEditCourse(course);
    setEditCourseForm({
      name: course.name || '',
      code: course.code || '',
      description: course.description || '',
      status: course.status || 'Active',
    });
  }

  async function handleUpdateCourse() {
    try {
      setIsSaving(true);
      setError('');
      await adminService.updateLibraryCourse(editCourse.id, editCourseForm);
      await loadCourses(selectedSemester);
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
      setEditCourse(null);
      setEditCourseForm(EMPTY_COURSE_FORM);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  function openDeleteCourse(course) {
    setError('');
    setDeleteCourse(course);
  }

  async function handleDeleteCourse() {
    if (!deleteCourse) return;
    try {
      setIsSaving(true);
      setError('');
      await adminService.deleteLibraryCourse(deleteCourse.id, true);
      await loadCourses(selectedSemester);
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
      setSelectedCourse(current => current?.id === deleteCourse.id ? null : current);
      setSelectedCourseDocuments(current => deleteCourse.id === selectedCourse?.id ? [] : current);
      setDeleteCourse(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDownloadDocument(doc) {
    try {
      setError('');
      const documentId = doc.documentId || doc.id;
      const blob = await fetchDocumentBlob(documentId, 'download');
      const objectUrl = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = objectUrl;
      link.download = doc.documentName || doc.description || doc.title || `document-${documentId}`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setError(err.message || 'Could not download this document.');
    }
  }

  async function handleDeleteCourseDocument() {
    if (!deleteDoc) return;
    try {
      setIsSaving(true);
      setError('');
      const documentId = deleteDoc.documentId || deleteDoc.id;
      await adminService.deleteDocument(documentId);
      setSelectedCourseDocuments(current => current.filter(doc => (doc.documentId || doc.id) !== documentId));
      setPreviewDoc(current => (current?.id === documentId ? null : current));
      setDeleteDoc(null);
      if (selectedSemester) {
        const courses = await fetchSemesterCourses(selectedSemester);
        setSelectedCourses(courses);
        setSelectedCourse(current => current ? courses.find(course => course.id === current.id) || current : current);
      }
      await loadSemesters(selectedMajorId ? Number(selectedMajorId) : null);
    } catch (err) {
      setError(err.message || 'Could not delete document.');
    } finally {
      setIsSaving(false);
    }
  }

  const selectedMajorObj = majors.find(m => String(m.id) === String(selectedMajorId));

  // Courses page early return.
  if (selectedSemester) {
    const courses = selectedCourses;
    if (selectedCourse) {
      return (
        <div className="admin-page">
          <button className="lib-courses-back" type="button" onClick={() => { setSelectedCourse(null); setSelectedCourseDocuments([]); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Back to Courses
          </button>

          <AdminPageHeader
            title={`${selectedCourse.name} Documents`}
            description={`${selectedSemester.name} / ${selectedCourse.code}. Review uploaded documents for this course only.`}
          />

          <div className="lib-courses-stat-card" style={{ width: 220 }}>
            <div className="lib-courses-stat-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" stroke="#4648D4" strokeWidth="2" strokeLinejoin="round"/>
                <polyline points="14 2 14 8 20 8" stroke="#4648D4" strokeWidth="2" strokeLinejoin="round"/>
              </svg>
            </div>
            <div>
              <div className="lib-courses-stat-label">TOTAL DOCUMENTS</div>
              <div className="lib-courses-stat-value">{selectedCourseDocuments.length}</div>
            </div>
          </div>

          <div className="lib-table-card lib-courses-tbl">
            {error && <p className="error-message" style={{ padding: '0 24px' }}>{error}</p>}
            <AdminTable className="lib-table lib-table--courses">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Type</th>
                  <th>Size</th>
                  <th>Uploaded At</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {selectedCourseDocuments.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--dark-muted, #8c8a9e)' }}>
                      No uploaded documents for this course yet.
                    </td>
                  </tr>
                ) : selectedCourseDocuments.map(doc => {
                  const documentId = doc.documentId || doc.id;
                  const documentType = doc.documentType || doc.type;
                  const documentSize = doc.documentSize ?? (Number(doc.sizeMb || 0) * 1024 * 1024);
                  const status = doc.status;
                  const normalizedDoc = {
                    ...doc,
                    id: documentId,
                    type: documentType,
                    size: doc.size || formatDocumentSize(documentSize),
                    documentName: doc.documentName || doc.description,
                  };
                  return (
                    <tr
                      key={documentId}
                      className="lib-course-row lib-course-row-clickable"
                      onClick={() => setPreviewDoc(normalizedDoc)}
                    >
                      <td>
                        <div className="lib-course-name-cell">
                          <div>
                            <div className="lib-course-name">{doc.title || doc.documentName || doc.description}</div>
                            <div className="lib-course-code">{doc.documentName || doc.description || doc.uploader?.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="lib-row-muted">{String(documentType || '').toUpperCase() || 'FILE'}</td>
                      <td className="lib-row-muted">{doc.size || formatDocumentSize(documentSize)}</td>
                      <td className="lib-row-muted">{formatDateTime(doc.uploadedAt || doc.createdAt)}</td>
                      <td>
                        {status ? <span className={`lib-status-badge ${status === 'Approved' ? 'lib-status-active' : status === 'Pending' ? 'lib-status-draft' : 'lib-status-archived'}`}>{status}</span> : '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          className="lib-icon-delete-btn"
                          type="button"
                          aria-label="Preview document"
                          title="Preview"
                          onClick={(event) => {
                            event.stopPropagation();
                            setPreviewDoc(normalizedDoc);
                          }}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                            <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                          </svg>
                        </button>
                        <button
                          className="lib-icon-delete-btn"
                          type="button"
                          aria-label="Delete document"
                          title="Delete"
                          onClick={(event) => {
                            event.stopPropagation();
                            setDeleteDoc(normalizedDoc);
                          }}
                          style={{ marginLeft: 8 }}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                            <polyline points="3 6 5 6 21 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            <path d="M19 6l-1 14H6L5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            <path d="M9 6V4h6v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AdminTable>
          </div>

          {previewDoc && (
            <div className="lib-modal-overlay" onClick={() => setPreviewDoc(null)}>
              <div className="dm-preview-modal" onClick={e => e.stopPropagation()}>
                <div className="dm-preview-header">
                  <div className="dm-preview-header-left">
                    <div>
                      <h2 className="dm-preview-title">{previewDoc.title || previewDoc.documentName}</h2>
                      <p className="dm-preview-meta">
                        {String(previewDoc.type || '').toUpperCase() || 'FILE'} &nbsp;&bull;&nbsp; {selectedCourse.code} &nbsp;&bull;&nbsp; {previewDoc.size}
                      </p>
                    </div>
                  </div>
                  <button className="rq-close-btn" aria-label="Close preview" onClick={() => setPreviewDoc(null)}>x</button>
                </div>
                <div className="dm-review-layout">
                  <div className="dm-preview-body">
                    {canEmbedPreview(previewDoc.type) ? (
                      previewUrl ? (
                        <iframe className="dm-preview-frame" title={`Preview ${previewDoc.title || previewDoc.documentName}`} src={previewUrl} />
                      ) : (
                        <div className="dm-preview-thumb">
                          <p className={previewError ? "error-message" : undefined}>{previewError || 'Loading preview...'}</p>
                        </div>
                      )
                    ) : (
                      <div className="dm-preview-thumb">
                        <p className="dm-preview-thumb-name">{previewDoc.title || previewDoc.documentName}</p>
                        <p className="dm-preview-thumb-size">Preview is not available for this file type.</p>
                      </div>
                    )}
                  </div>
                  <div className="dm-preview-info">
                    <div className="dm-preview-info-row">
                      <span>Uploaded by</span>
                      <strong>{previewDoc.uploader?.name || 'Unknown'}</strong>
                    </div>
                    <div className="dm-preview-info-row">
                      <span>Upload time</span>
                      <strong>{previewDoc.uploadedAt || 'Not available'}</strong>
                    </div>
                    <div className="dm-preview-info-row">
                      <span>Status</span>
                      {previewDoc.status ? <span className={`lib-status-badge ${previewDoc.status === 'Approved' ? 'lib-status-active' : previewDoc.status === 'Pending' ? 'lib-status-draft' : 'lib-status-archived'}`}>{previewDoc.status}</span> : '—'}
                    </div>
                    <div className="dm-preview-info-row dm-preview-info-description">
                      <span>Description</span>
                      <strong>{previewDoc.description || previewDoc.documentName || 'No description'}</strong>
                    </div>
                    <div className="dm-preview-info-row">
                      <span>File</span>
                      <button type="button" className="dm-download-link" onClick={() => handleDownloadDocument(previewDoc)}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                          <path d="M7 10l5 5 5-5M12 15V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                        Download
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {deleteDoc && (
            <div className="lib-modal-overlay" onClick={() => setDeleteDoc(null)}>
              <div className="lib-modal-card lib-modal-delete" onClick={e => e.stopPropagation()}>
                <div className="lib-delete-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" fill="#fee2e2" stroke="#ef4444" strokeWidth="2" strokeLinejoin="round"/>
                    <line x1="12" y1="9" x2="12" y2="13" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/>
                    <circle cx="12" cy="17" r="1" fill="#ef4444"/>
                  </svg>
                </div>
                <div className="lib-delete-content">
                  <h2 className="lib-delete-title">Delete Document?</h2>
                  <p className="lib-delete-body">
                    Delete <strong>{deleteDoc.title || deleteDoc.documentName}</strong> from <strong>{selectedCourse.name}</strong>.
                    This will also remove related quiz, chat, summary, share, comment, and report data. This action cannot be undone.
                  </p>
                </div>

                <div className="lib-modal-divider" />

                <div className="lib-modal-footer">
                  <button className="lib-modal-cancel-btn" type="button" onClick={() => setDeleteDoc(null)}>
                    Keep Document
                  </button>
                  <button className="lib-modal-delete-btn" type="button" onClick={handleDeleteCourseDocument} disabled={isSaving}>
                    {isSaving ? 'Deleting...' : 'Delete Document'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }
    return (
      <div className="admin-page">
        {/* Back link */}
        <button className="lib-courses-back" type="button" onClick={() => { setSelectedSemester(null); setSelectedCourse(null); setSelectedCourseDocuments([]); setSelectedCourses([]); setPage(1); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Back to Semesters
        </button>

        <AdminPageHeader
          title={`${selectedSemester.name} Courses`}
          description="Manage and review all courses for the current academic term."
        />

        <div className="admin-course-actions">
          <div className="lib-courses-stat-card">
            <div className="lib-courses-stat-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" stroke="#4648D4" strokeWidth="2" strokeLinecap="round"/>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" stroke="#4648D4" strokeWidth="2"/>
              </svg>
            </div>
            <div>
              <div className="lib-courses-stat-label">TOTAL COURSES</div>
            <div className="lib-courses-stat-value">{courses.length}</div>
            </div>
          </div>

          <div className="admin-course-buttons">
            <div className="admin-major-filter">
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--dark-muted, #6b7280)', whiteSpace: 'nowrap' }}>Major:</span>
              <select
                value={selectedMajorId}
                onChange={e => handleSelectMajor(e.target.value, true)}
                className="lib-form-input"
                aria-label="Filter courses by major"
              >
                <option value="">All Majors</option>
                {majors.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
            <button
              className="lib-create-btn"
              type="button"
              disabled={loadingCourses || isSaving}
              onClick={() => {
                setError('');
                setCourseSemesterId('');
                setCreateCourseModal(true);
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
              </svg>
              Create Course
            </button>
          </div>
        </div>

        {/* Courses table */}
        <div className="lib-table-card lib-courses-tbl">
          <AdminTable className="lib-table lib-table--courses">
            <thead>
              <tr>
                <th>Course Name</th>
                <th>Documents</th>
                <th>Last Updated</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedItems.map(course => (
                <tr key={course.id} className="lib-course-row">
                  <td>
                    <div className="lib-course-name-cell">
                      <div>
                        <button className="lib-course-name" type="button" onClick={() => loadCourseDocuments(course)} style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}>{course.name}</button>
                        <div className="lib-course-code" style={{ color: course.iconColor }}>{course.code}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="lib-course-docs">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" stroke="#8c8a9e" strokeWidth="2" strokeLinejoin="round"/>
                        <polyline points="14 2 14 8 20 8" stroke="#8c8a9e" strokeWidth="2" strokeLinejoin="round"/>
                      </svg>
                      {course.docs}
                    </div>
                  </td>
                  <td className="lib-row-muted">{course.updated}</td>
                  <td>
                    <span className={`lib-status-badge ${
                      course.status === 'Active'   ? 'lib-status-active'   :
                      course.status === 'Archived' ? 'lib-status-archived' :
                      'lib-status-draft'
                    }`}>{course.status}</span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button className="action-btn" type="button" aria-label="View course documents" title="View documents" onClick={() => loadCourseDocuments(course)}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                        </svg>
                      </button>
                      <button className="action-btn" type="button" aria-label="Edit course" title="Edit course" onClick={() => openEditCourse(course)} disabled={isSaving}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                          <path d="M12 20h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                        </svg>
                      </button>
                      <button className="action-btn action-delete" type="button" aria-label="Delete course" title="Delete course" onClick={() => openDeleteCourse(course)} disabled={isSaving}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                          <polyline points="3 6 5 6 21 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                          <path d="M19 6l-1 14H6L5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                          <path d="M9 6V4h6v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
          {!totalItems && <div className="lib-empty-state" role="status">
            {loadingCourses || isLoading ? 'Loading courses…' : error ? 'Unable to load courses.' : 'No courses yet.'}
          </div>}

          {/* Pagination */}
          <div className="lib-pagination">
            <span className="lib-pagination-info">
              {totalItems > 0 && <>Showing {(safePage - 1) * ITEMS_PER_PAGE + 1} to {Math.min(safePage * ITEMS_PER_PAGE, totalItems)} of </>}<strong>{totalItems}</strong> entries
            </span>
            <div className="lib-pagination-controls">
              <button className="lib-page-btn" type="button" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>
                Previous
              </button>
              {pageNums.map((p, i) =>
                p === '...' ? (
                  <span key={'ellipsis-'+i} className="lib-page-ellipsis">...</span>
                ) : (
                  <button key={p} className={`lib-page-num${safePage === p ? ' active' : ''}`} type="button" onClick={() => setPage(p)}>
                    {p}
                  </button>
                )
              )}
              <button className="lib-page-btn" type="button" disabled={safePage === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Create course modal */}
        {deleteCourse && (
          <div className="lib-modal-overlay" onClick={() => setDeleteCourse(null)}>
            <div className="lib-modal-card lib-modal-delete" onClick={e => e.stopPropagation()}>
              <div className="lib-delete-icon-wrap">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" fill="#fee2e2" stroke="#ef4444" strokeWidth="2" strokeLinejoin="round"/>
                  <line x1="12" y1="9" x2="12" y2="13" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/>
                  <circle cx="12" cy="17" r="1" fill="#ef4444"/>
                </svg>
              </div>
              <div className="lib-delete-content">
                <h2 className="lib-delete-title">Delete Course?</h2>
                <p className="lib-delete-body">
                  Delete <strong>{deleteCourse.name}</strong> ({deleteCourse.code}) from <strong>{selectedSemester.name}</strong>.
                  {Number(deleteCourse.docs || 0) > 0
                    ? ` This will also permanently delete ${deleteCourse.docs} document${Number(deleteCourse.docs) === 1 ? '' : 's'} in this course and all related quiz, chat, summary, share, comment, and report data.`
                    : ' This course has no documents.'}
                  {' '}This action cannot be undone.
                </p>
              </div>

              <div className="lib-modal-divider" />

              <div className="lib-modal-footer">
                <button className="lib-modal-cancel-btn" type="button" onClick={() => setDeleteCourse(null)}>
                  Keep Course
                </button>
                <button className="lib-modal-delete-btn" type="button" onClick={handleDeleteCourse} disabled={isSaving}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <polyline points="3 6 5 6 21 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    <path d="M19 6l-1 14H6L5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    <path d="M9 6V4h6v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  {isSaving ? 'Deleting...' : Number(deleteCourse.docs || 0) > 0 ? 'Delete Course and Documents' : 'Delete Course'}
                </button>
              </div>
            </div>
          </div>
        )}

        {createCourseModal && (
          <div className="lib-modal-overlay" onClick={() => setCreateCourseModal(false)}>
            <div className="lib-modal-card lib-modal-edit" onClick={e => e.stopPropagation()}>
              <h2 className="lib-modal-title">Create Course</h2>
              <p className="lib-modal-subtitle">Add a new course to <strong>{selectedSemester.name}</strong>.</p>

              <div className="lib-modal-divider" />

              {error && <p className="error-message">{error}</p>}
              {courseSemesterPicker}

              <div className="lib-form-group">
                <label className="lib-form-label">Course Name</label>
                <input
                  className="lib-form-input"
                  type="text"
                  placeholder="e.g. Introduction to Algorithms"
                  value={createCourseForm.name}
                  onChange={e => setCreateCourseForm(form => ({ ...form, name: e.target.value }))}
                />
              </div>

              <div className="lib-form-group">
                <label className="lib-form-label">Course Code</label>
                <input
                  className="lib-form-input"
                  type="text"
                  placeholder="e.g. CS-101"
                  value={createCourseForm.code}
                  onChange={e => setCreateCourseForm(form => ({ ...form, code: e.target.value }))}
                />
              </div>

              <div className="lib-form-group">
                <label className="lib-form-label">Description</label>
                <textarea
                  className="lib-form-textarea"
                  rows={8}
                  placeholder="Brief description of the course..."
                  value={createCourseForm.description}
                  onChange={e => setCreateCourseForm(form => ({ ...form, description: e.target.value }))}
                />
              </div>

              <div className="lib-form-group">
                <label className="lib-form-label">Status</label>
                <div className="lib-form-radio-row">
                  <label className="lib-radio-label">
                    <input type="radio" name="course-status" checked={createCourseForm.status === 'Active'} onChange={() => setCreateCourseForm(form => ({ ...form, status: 'Active' }))} className="lib-radio-input" /> Active
                  </label>
                  <label className="lib-radio-label">
                    <input type="radio" name="course-status" checked={createCourseForm.status === 'Draft'} onChange={() => setCreateCourseForm(form => ({ ...form, status: 'Draft' }))} className="lib-radio-input" /> Draft
                  </label>
                  <label className="lib-radio-label">
                    <input type="radio" name="course-status" checked={createCourseForm.status === 'Archived'} onChange={() => setCreateCourseForm(form => ({ ...form, status: 'Archived' }))} className="lib-radio-input" /> Archived
                  </label>
                </div>
              </div>

              <div className="lib-modal-divider" />

              <div className="lib-modal-footer">
                <button className="lib-modal-cancel-btn" type="button" onClick={() => setCreateCourseModal(false)}>Cancel</button>
                <button className="lib-modal-save-btn" type="button" onClick={handleCreateCourse} disabled={isSaving || !targetCourseSemesterId}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
                  </svg>
                  {isSaving ? 'Creating...' : 'Create Course'}
                </button>
              </div>
            </div>
          </div>
        )}

        {editCourse && (
          <div className="lib-modal-overlay" onClick={() => setEditCourse(null)}>
            <div className="lib-modal-card lib-modal-edit" onClick={e => e.stopPropagation()}>
              <h2 className="lib-modal-title">Edit Course</h2>
              <p className="lib-modal-subtitle">Update information for <strong>{editCourse.name}</strong>.</p>

              <div className="lib-modal-divider" />

              {error && <p className="error-message">{error}</p>}

              <div className="lib-form-group">
                <label className="lib-form-label">Course Name</label>
                <input
                  className="lib-form-input"
                  type="text"
                  value={editCourseForm.name}
                  onChange={e => setEditCourseForm(form => ({ ...form, name: e.target.value }))}
                />
              </div>

              <div className="lib-form-group">
                <label className="lib-form-label">Course Code</label>
                <input
                  className="lib-form-input"
                  type="text"
                  value={editCourseForm.code}
                  onChange={e => setEditCourseForm(form => ({ ...form, code: e.target.value }))}
                />
              </div>

              <div className="lib-form-group">
                <label className="lib-form-label">Description</label>
                <textarea
                  className="lib-form-textarea"
                  rows={8}
                  value={editCourseForm.description}
                  onChange={e => setEditCourseForm(form => ({ ...form, description: e.target.value }))}
                />
              </div>

              <div className="lib-modal-divider" />

              <div className="lib-modal-footer">
                <button className="lib-modal-cancel-btn" type="button" onClick={() => setEditCourse(null)}>Cancel</button>
                <button className="lib-modal-save-btn" type="button" onClick={handleUpdateCourse} disabled={isSaving || !editCourseForm.name.trim()}>
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (searchParams.has('curricula')) {
    return <div className="admin-page">
      <Curricula majors={majors} close={() => setSearchParams(initialMajorId ? {majorId:initialMajorId} : {})} />
    </div>;
  }

  if (showPlacements) {
    return <LibraryPlacements onClose={() => setShowPlacements(false)} />;
  }

  return (
    <div className="admin-page">
      <AdminPageHeader title="Library Management"
        description="Organize semesters, course folders, and documents across student libraries.">
        <button className="admin-primary" type="button" onClick={() => setSearchParams({majorId:selectedMajorId || '',curricula:'versions'})}>
          <CalendarDays size={16} /> Curricula
        </button>
        <button className="admin-primary" type="button" onClick={() => setShowPlacements(true)}>
          <Layers size={16} /> Course Placement
        </button>
        <button className="admin-primary" type="button" onClick={openCreate}>
          <Plus size={16} /> Create Semester
        </button>
      </AdminPageHeader>

      <div className="admin-metrics">
        <AdminMetricCard label="Total Semesters" value={displaySemesters.length} icon={CalendarDays} tone="blue" />
        <AdminMetricCard label="Course Folders" value={totalCourses} icon={FolderOpen} tone="green" />
        <AdminMetricCard label="Total Documents" value={totalDocs} icon={Files} tone="orange" to="/admin/documents" />
        <AdminMetricCard label="Storage Used" value={`${storageMb.toFixed(1)} MB`} suffix="/ 1 TB" to="/admin/storage">
          <div
            className="admin-storage-ring"
            style={{ "--storage-usage": `${Math.min(storagePercent, 100)}%` }}
          >
            <span><span className="sr-only">Used capacity: </span>{storagePercentLabel}</span>
          </div>
        </AdminMetricCard>
        <AdminMetricCard label="Total Items" value={totalCourses + totalDocs} icon={Layers} tone="blue" />
      </div>

      <div className="lib-table-card">
        <div className="lib-actions-row">
          <div className="lib-search-wrapper">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="lib-search-icon">
              <circle cx="11" cy="11" r="8" stroke="#8c8a9e" strokeWidth="2"/>
              <path d="m21 21-4.35-4.35" stroke="#8c8a9e" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            <input
              type="text"
              placeholder="Search semester..."
              className="lib-search-input"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
            />
          </div>

          {/* Major Filter Dropdown */}
          <div className="admin-major-filter">
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--dark-muted, #6b7280)', whiteSpace: 'nowrap' }}>Major:</span>
            <select
              value={selectedMajorId}
              onChange={e => handleSelectMajor(e.target.value)}
              className="lib-form-input"
              aria-label="Major"
            >
              <option value="">All Majors</option>
              {majors.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            {selectedMajorId && (
              <button
                type="button"
                onClick={() => handleSelectMajor('')}
                style={{
                  background: 'var(--dark-inset, #f3f4f6)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  color: 'var(--dark-copy, #4b5563)',
                  fontWeight: 500,
                }}
                title="Clear major filter"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        {/* Filter Info Banner */}
        {selectedMajorObj && (
          <div style={{
            margin: '0 var(--admin-pad) 14px',
            padding: '8px 14px',
            background: 'var(--dark-selected, #eef2ff)',
            border: '1px solid #c7d2fe',
            borderRadius: 8,
            fontSize: 13,
            color: 'var(--dark-accent, #3730a3)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span>Showing semesters belonging to major: <strong>{selectedMajorObj.name}</strong></span>
            <button
              type="button"
              onClick={() => handleSelectMajor('')}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--dark-accent, #4f46e5)',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 12,
              }}
            >
              Show All
            </button>
          </div>
        )}
        {error && <p className="error-message" style={{ padding: '0 24px' }}>{error}</p>}
        <AdminTable className="lib-table">
          <thead>
            <tr>
              <th>SEMESTER NAME</th>
              <th>CREATED AT</th>
              <th>UPDATED AT</th>
              <th>COURSES</th>
              <th>DOCS</th>
              <th>STORAGE</th>
              <th style={{ textAlign: 'right' }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {!isLoading && pagedItems.map(row => (
                <tr
                  key={row.key || row.id}
                  className="lib-row-clickable"
                  onClick={() => { loadCourses(row); setPage(1); }}
                >
                <td className="lib-row-name">
                  {row.name}
                  {row.isGrouped && (
                    <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 600, color: 'var(--admin-muted)', background: 'var(--admin-tint)', border: '1px solid var(--admin-line)', borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>
                      {row.semesterIds.length} majors
                    </span>
                  )}
                </td>
                <td className="lib-row-muted">{row.createdAt}</td>
                <td className="lib-row-muted">{row.updatedAt || 'Not updated'}</td>
                <td className="lib-row-muted">{row.courses}</td>
                <td className="lib-row-muted">{row.docs}</td>
                <td className="lib-row-muted">{row.storage || '—'}</td>
                <td style={{ textAlign: 'right' }}>
                  <div className="user-actions-cell" onClick={event => event.stopPropagation()}>
                    <button type="button" className="action-btn" disabled={row.isGrouped} title={row.isGrouped ? 'Select a major to edit this semester' : 'Edit'} onClick={() => openEdit(row)}>
                      <Pencil size={17} />
                    </button>
                    <button type="button" className="action-btn action-delete" disabled={row.isGrouped} title={row.isGrouped ? 'Select a major to delete this semester' : 'Delete'} onClick={() => openDelete(row)}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        {(isLoading || !totalItems) && (
          <div className="lib-empty-state" role="status">
            {isLoading ? 'Loading semesters…' : error ? 'Unable to load semesters.'
              : search.trim() ? `No results found for “${search.trim()}”`
              : selectedMajorId ? 'No semesters for this major yet.' : 'No semesters yet.'}
          </div>
        )}

        {/* Pagination */}
        <div className="lib-pagination">
          <span className="lib-pagination-info">
            {totalItems > 0 && <>Showing {(safePage - 1) * ITEMS_PER_PAGE + 1} to {Math.min(safePage * ITEMS_PER_PAGE, totalItems)} of </>}<strong>{totalItems}</strong> semesters
          </span>
          <div className="lib-pagination-controls">
            <button className="lib-page-btn" type="button" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>
              Previous
            </button>
            {pageNums.map((p, i) =>
              p === '...' ? (
                <span key={'ellipsis-'+i} className="lib-page-ellipsis">...</span>
              ) : (
                <button key={p} className={`lib-page-num${safePage === p ? ' active' : ''}`} type="button" onClick={() => setPage(p)}>
                  {p}
                </button>
              )
            )}
            <button className="lib-page-btn" type="button" disabled={safePage === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
              Next
            </button>
          </div>
        </div>
      </div>

      {/* EDIT MODAL */}
      {editSemester && (
        <div className="lib-modal-overlay" onClick={() => setEditSemester(null)}>
          <div className="lib-modal-card lib-modal-edit" onClick={e => e.stopPropagation()}>
            <h2 className="lib-modal-title">Edit Semester</h2>
            <p className="lib-modal-subtitle">Update the semester name stored in the SEMESTER table.</p>

            <div className="lib-modal-divider" />

            <div className="lib-form-group">
              <label className="lib-form-label">Semester Name</label>
              <input
                className="lib-form-input"
                type="text"
                value={editSemester.name}
                onChange={e => setEditSemester(s => ({ ...s, name: e.target.value }))}
              />
            </div>

            <div className="lib-modal-divider" />

            <div className="lib-modal-footer">
              <button className="lib-modal-cancel-btn" type="button" onClick={() => setEditSemester(null)}>Cancel</button>
              <button className="lib-modal-save-btn" type="button" onClick={handleUpdateSemester} disabled={isSaving || !editSemester.name?.trim()}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                  <path d="M17 21v-8H7v8M7 3v5h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete modal */}
      {deleteSemester && (
        <div className="lib-modal-overlay" onClick={() => setDeleteSemester(null)}>
          <div className="lib-modal-card lib-modal-delete" onClick={e => e.stopPropagation()}>
            <div className="lib-delete-icon-wrap">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" fill="#fee2e2" stroke="#ef4444" strokeWidth="2" strokeLinejoin="round"/>
                <line x1="12" y1="9" x2="12" y2="13" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="12" cy="17" r="1" fill="#ef4444"/>
              </svg>
            </div>
            <div className="lib-delete-content">
              <h2 className="lib-delete-title">Delete Semester?</h2>
              <p className="lib-delete-body">
                Are you sure you want to delete <strong>{deleteSemester.name}</strong>?
                This will permanently remove all associated course references and data. This action cannot be undone.
              </p>
            </div>

            <div className="lib-modal-divider" />

            <div className="lib-modal-footer">
              <button className="lib-modal-cancel-btn" type="button" onClick={() => setDeleteSemester(null)}>
                Keep Semester
              </button>
              <button className="lib-modal-delete-btn" type="button" onClick={handleDeleteSemester} disabled={isSaving}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <polyline points="3 6 5 6 21 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <path d="M19 6l-1 14H6L5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <path d="M9 6V4h6v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {isSaving ? 'Deleting...' : 'Delete Semester'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE MODAL */}
      {createModal && (
        <div className="lib-modal-overlay" onClick={() => setCreateModal(false)}>
          <div className="lib-modal-card lib-modal-edit" onClick={e => e.stopPropagation()}>
            <h2 className="lib-modal-title">Create Semester</h2>
            <p className="lib-modal-subtitle">Create a semester record in the SEMESTER table.</p>

            <div className="lib-modal-divider" />

            {error && <p className="error-message">{error}</p>}

            <div className="lib-form-group">
              <label className="lib-form-label">Semester Name *</label>
              <input
                className="lib-form-input"
                type="text"
                placeholder="e.g. Spring 2026"
                value={createForm.name}
                onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))}
                autoFocus
              />
            </div>

            <div className="lib-form-group">
              <label className="lib-form-label">Belongs to Major (Optional)</label>
              <select
                className="lib-form-input"
                value={createForm.majorId}
                onChange={e => setCreateForm(f => ({ ...f, majorId: e.target.value }))}
              >
                <option value="">-- No Major / General --</option>
                {majors.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div className="lib-modal-divider" />

            <div className="lib-modal-footer">
              <button className="lib-modal-cancel-btn" type="button" onClick={() => setCreateModal(false)}>Cancel</button>
              <button className="lib-modal-save-btn" type="button" onClick={handleCreateSemester} disabled={isSaving || !createForm.name.trim()}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
                </svg>
                {isSaving ? 'Creating...' : 'Create Semester'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LibraryManagementPage;
