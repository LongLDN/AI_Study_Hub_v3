import { useNavigate, useOutletContext } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader";
import { useState, useEffect, useMemo, useRef } from "react";
import ConfirmModal from "../../components/common/ConfirmModal";
import LibraryUploadModal from "../../components/student/LibraryUploadModal";
import { CheckCircle2, Upload, X } from "lucide-react";
import {
  libraryApi,
  userSubjectApi,
} from "../../services/libraryApi";
import {
  formatStorageBytes,
  storagePercentOf,
} from "../../utils/formatStorage";
import { practiceTestApi } from "../../services/practiceTestApi";

// Badge config.
function isMockSeedDocument(doc) {
  return String(doc?.documentName || "").toLowerCase().startsWith("mock-");
}

function getCurrentUserId() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    return Number(user.userId || user.id || 1);
  } catch {
    return 1;
  }
}

const SEMESTER_BADGE = {
  "Semester 0": { bg: "bg-yellow-100", text: "text-yellow-700", id: "S0" },
  "Semester 1": { bg: "bg-cyan-100", text: "text-cyan-600", id: "S1" },
  "Semester 2": { bg: "bg-orange-100", text: "text-orange-500", id: "S2" },
  "Semester 3": { bg: "bg-green-100", text: "text-green-600", id: "S3" },
  "Semester 4": { bg: "bg-purple-100", text: "text-purple-600", id: "S4" },
  "Semester 5": { bg: "bg-blue-100", text: "text-blue-600", id: "S5" },
  "Semester 6": { bg: "bg-pink-100", text: "text-pink-600", id: "S6" },
  "Semester 7": { bg: "bg-indigo-100", text: "text-indigo-600", id: "S7" },
  "Semester 8": { bg: "bg-red-100", text: "text-red-600", id: "S8" },
  "Semester 9": { bg: "bg-teal-100", text: "text-teal-600", id: "S9" },
};

const FolderIcon = () => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
  >
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

const MoreIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </svg>
);

/**
 * Bộ lọc ngành cho Library.
 *
 * Dựng riêng thay vì dùng MajorSelector của Home: cái đó là nút pill viền tím bề ngang
 * cố định, đặt cạnh nút Create course sẽ thành hai kiểu nút chỏi nhau. Ở đây lấy đúng
 * hình dáng nút Create course nhưng ở sắc độ phụ, để cặp nút đọc như một bộ.
 */
function MajorFilterDropdown({ majors, selectedMajorId, onSelect }) {
  const [isOpen, setIsOpen] = useState(false);
  const activeMajor = majors.find((m) => m.majorId === selectedMajorId);

  return (
    <div className="relative">
      {isOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
      )}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        // Bề ngang cố định: nhãn dài ngắn khác nhau theo tên ngành, để nó co giãn
        // thì nút Create course bên cạnh bị đẩy chạy ngang mỗi lần đổi bộ lọc.
        className="flex items-center justify-between gap-2 w-[200px] px-5 py-2.5 bg-white border border-gray-200 hover:border-indigo-400 text-gray-700 hover:text-indigo-600 text-sm font-semibold rounded-xl transition-colors"
        title={activeMajor?.majorName || "All majors"}
      >
        <span className="truncate">
          {activeMajor?.majorName || "All majors"}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className={
            "flex-shrink-0 transition-transform " + (isOpen ? "rotate-180" : "")
          }
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 z-50 w-[240px] bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden py-1">
          <button
            onClick={() => {
              onSelect(null);
              setIsOpen(false);
            }}
            className={
              "w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium text-left transition-colors " +
              (selectedMajorId == null
                ? "bg-indigo-50 text-indigo-700"
                : "text-gray-700 hover:bg-gray-50")
            }
          >
            All majors
            {selectedMajorId == null && <CheckIcon />}
          </button>
          {majors.map((m) => {
            const isSelected = selectedMajorId === m.majorId;
            return (
              <button
                key={m.majorId}
                onClick={() => {
                  onSelect(m.majorId);
                  setIsOpen(false);
                }}
                className={
                  "w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium text-left transition-colors " +
                  (isSelected
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-gray-700 hover:bg-gray-50")
                }
              >
                <span className="truncate">{m.majorName}</span>
                {isSelected && <CheckIcon />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const CheckIcon = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    className="flex-shrink-0"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

function semesterOrderValue(semester = {}) {
  const nameNumber = String(semester.semesterName || "").match(/\d+/);
  if (nameNumber) return Number(nameNumber[0]);
  const idNumber = Number(semester.semesterId);
  return Number.isFinite(idNumber) ? idNumber : Number.MAX_SAFE_INTEGER;
}

function CreateCourseModal({ semesters, preferredMajorId, userSubjectIds, onClose, onCreated }) {
  const dialog = useRef(null);
  const [majorOverride, setMajorOverride] = useState(null);
  const [termSearch, setTermSearch] = useState("");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState(null);
  const [semesterId, setSemesterId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  const majorNames = new Map();
  for (const sem of semesters) {
    if (sem.majorId != null) majorNames.set(String(sem.majorId), sem.majorName || `Major ${sem.majorId}`);
  }
  const preferred = String(preferredMajorId ?? "");
  const major = majorOverride ?? (majorNames.has(preferred) ? preferred : "");
  const majors = [...majorNames].sort(([a, nameA], [b, nameB]) =>
    Number(b === preferred) - Number(a === preferred) || nameA.localeCompare(nameB));
  const visibleSemesters = semesters.filter(sem =>
    !major || sem.majorId == null || String(sem.majorId) === major);
  const added = new Set(userSubjectIds);
  const query = search.trim().toLowerCase();
  const choices = visibleSemesters.flatMap(sem => (sem.subjects ?? [])
    .filter(course => !added.has(course.subjectId) &&
      `${course.subjectCode ?? ""} ${course.subjectName}`.toLowerCase().includes(query))
    .map(course => ({ course, sem })));
  const options = visibleSemesters.sort((a,b) => semesterOrderValue(a) - semesterOrderValue(b));
  const names = new Set(options.map(sem => sem.semesterName));

  const terms = options.filter(sem =>
    [sem.semesterName, sem.majorName].join(" ").toLowerCase().includes(termSearch.trim().toLowerCase()));
  const searchStyle = "w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2.5 text-sm focus:border-indigo-500 dark:border-slate-600";
  const listStyle = "mt-2 h-[21dvh] space-y-1 overflow-y-auto overscroll-contain pr-1 md:h-[clamp(9rem,94dvh-19rem,24rem)]";
  const rowStyle = selected => "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 text-left text-sm " +
    (selected ? "border-indigo-400 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200"
      : "border-transparent hover:bg-slate-50 dark:hover:bg-slate-800");

  async function create() {
    setCreating(true);
    setError("");
    try {
      await onCreated({ subject, semesterId });
    } catch (err) {
      setError(err.message || "Could not add this course.");
      setCreating(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="create-course-title"
      onCancel={e => { e.preventDefault(); if (!creating) onClose(); }}
      className="m-auto w-[min(94vw,56rem)] max-h-[94dvh] rounded-2xl bg-white p-4 text-gray-800 shadow-xl backdrop:bg-black/40 sm:p-6 dark:bg-slate-900 dark:text-white">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="create-course-title" className="text-xl font-bold">Create course</h2>
        <button aria-label="Close" disabled={creating} onClick={onClose} className="rounded-lg p-1 hover:bg-gray-100 dark:hover:bg-slate-800"><X size={20} /></button>
      </div>
      <label htmlFor="library-course-major" className="mb-2 block text-sm font-semibold">Major</label>
      <select id="library-course-major" className={searchStyle + " mb-4 dark:bg-slate-900"}
        value={major} disabled={creating} onChange={e => {
          setMajorOverride(e.target.value);
          setSubject(null);
          setSemesterId(null);
          setSearch("");
          setTermSearch("");
          setError("");
        }}>
        {majors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        <option value="">All majors</option>
      </select>
      <div key={major} className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-6">
        <section className="min-w-0">
          <label htmlFor="library-course-search" className="mb-2 flex items-center justify-between text-sm font-semibold">
            Course <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{choices.length} available</span>
          </label>
          <input id="library-course-search" type="search" autoFocus placeholder="Search by course name or code"
            className={searchStyle} value={search} disabled={creating} onChange={e => setSearch(e.target.value)} />
          <div className={listStyle}>
            {!choices.length && <p className="p-4 text-center text-sm">No matching courses.</p>}
            {choices.map(({course, sem}) => {
              const selected = subject?.subjectId === course.subjectId;
              return <button key={course.subjectId} aria-pressed={selected} disabled={creating}
                onClick={() => {
                  if (!selected) {
                    setSubject(course);
                    setSemesterId(sem.semesterId);
                    setTermSearch("");
                  }
                  setError("");
                }}
                className={rowStyle(selected)}>
                <strong title={course.subjectName} className="min-w-0 break-all text-indigo-600 dark:text-indigo-300">
                  {course.subjectCode || course.code || course.subjectName}
                </strong>
                {selected && <CheckCircle2 size={16} aria-hidden="true" className="shrink-0" />}
              </button>;
            })}
          </div>
        </section>
        <section className="min-w-0 md:border-l md:border-slate-200 md:pl-6 dark:border-slate-700">
          <label htmlFor="library-term-search" className="mb-2 block text-sm font-semibold">Semester</label>
          <input id="library-term-search" type="search" placeholder="Search semesters" className={searchStyle}
            disabled={creating} value={termSearch} onChange={e => setTermSearch(e.target.value)} />
          <div className={listStyle}>
            {!terms.length && <p className="p-4 text-center text-sm">No matching semesters.</p>}
            {terms.map(sem => {
              const selected = semesterId === sem.semesterId;
              return <label key={sem.semesterId} className={rowStyle(selected)}>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {sem.semesterName}
                  {names.size !== options.length && sem.majorName && <small className="block">{sem.majorName}</small>}
                </span>
                <input type="radio" name="library-semester" className="shrink-0 accent-indigo-600"
                  checked={selected} disabled={creating || !subject} onChange={() => {setSemesterId(sem.semesterId); setError("");}} />
              </label>;
            })}
          </div>
        </section>
      </div>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 dark:border-slate-700">
        <p aria-live="polite" className="text-sm font-medium [overflow-wrap:anywhere]">
          {subject ? [subject.subjectCode || subject.subjectName, options.find(sem => sem.semesterId === semesterId)?.semesterName].join(" · ") : "Select a course to see its suggested semester."}
        </p>
        <button disabled={!subject || semesterId == null || creating} onClick={create}
          className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">
          {creating ? "Adding…" : "Add to Library"}
        </button>
      </div>
    </dialog>
  );
}

// Main page.
export default function StudentLibraryPage() {
  const navigate = useNavigate();
  const { selectedMajorId } = useOutletContext() ?? {};
  // allSemesters: system semesters and subjects used by Create Course.
  const [allSemesters, setAllSemesters] = useState([]);
  // addedSubjects: subjects the user has added to Library.
  // Normalized note.
  const [addedSubjects, setAddedSubjects] = useState([]); // [{ subjectId, addedAt }]
  // docCounts: file count by subjectId, used for display only.
  const [docCounts, setDocCounts] = useState({});
  // docStorage: total bytes by subjectId, used before removing a subject.
  const [docStorage, setDocStorage] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [uploaded, setUploaded] = useState(null);
  // null = All majors.
  const [filterMajorId, setFilterMajorId] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);
  // actionMenu stores the active semester and menu step.
  const [actionMenu, setActionMenu] = useState(null);

  // Stats: totalFiles, totalStorage
  const [totalFiles, setTotalFiles] = useState(0);
  const [totalStorageBytes, setTotalStorageBytes] = useState(0);
  const [totalGenerated, setTotalGenerated] = useState(0);
  const [maxStorageBytes, setMaxStorageBytes] = useState(1024 * 1024 * 1024);
  const userId = getCurrentUserId();

  useEffect(() => {
    // Normalized note.
    libraryApi
      .getOverview(userId)
      .then((overview) => {
        const semesters = Array.isArray(overview?.semesters)
          ? overview.semesters
          : [];
        const links = [];
        const counts = {};
        const storageBySubject = {};
        semesters.forEach((semester) => {
          (semester.subjects ?? []).forEach((subject) => {
            if (!subject.added) return;
            links.push({ subjectId: subject.subjectId });
            counts[subject.subjectId] = Number(subject.documentCount ?? 0);
            storageBySubject[subject.subjectId] = Number(
              subject.totalStorageBytes ?? 0,
            );
          });
        });

        setAllSemesters(semesters);
        setAddedSubjects(links);
        setDocCounts(counts);
        setDocStorage(storageBySubject);
        setTotalFiles(Number(overview?.totalFiles ?? 0));
        setTotalStorageBytes(Number(overview?.totalStorageBytes ?? 0));
        setMaxStorageBytes(Number(overview?.maxStorageBytes ?? 1024 * 1024 * 1024));
      })
      .catch(() => {
        setLoadError("Could not load your library. Please try again.");
        setAllSemesters([]);
        setAddedSubjects([]);
        setDocCounts({});
        setDocStorage({});
        setTotalFiles(0);
        setTotalStorageBytes(0);
        setMaxStorageBytes(1024 * 1024 * 1024);
      })
      .finally(() => setLoading(false));
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    practiceTestApi.count()
      .then((count) => {
        if (!cancelled) setTotalGenerated(count);
      })
      .catch(() => {
        if (!cancelled) setTotalGenerated(0);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const semesterRows = useMemo(() => {
    const remaining = new Set(addedSubjects.map((link) => link.subjectId));
    const rows = [];
    for (const sem of allSemesters) {
      if (!remaining.size) break;
      const subjects = [];
      for (const subject of sem.subjects ?? []) {
        const { subjectId, subjectName } = subject;
        if (!remaining.delete(subjectId)) continue;
        subjects.push({
          subjectId,
          subjectName,
          subjectCode: subject.subjectCode || subject.code || `SUB-${subjectId}`,
          semesterName: sem.semesterName,
          semesterId: sem.semesterId,
          docCount: docCounts[subjectId] ?? 0,
        });
      }
      if (subjects.length) rows.push({ ...sem, subjects });
    }
    return rows.sort((a, b) => semesterOrderValue(a) - semesterOrderValue(b));
  }, [allSemesters, addedSubjects, docCounts]);
  // Bộ lọc ngành chỉ có nghĩa khi Library thật sự trải trên nhiều ngành. Người chỉ
  // học một ngành mà thấy dropdown một mục thì đó là thứ thừa trên màn hình.
  const majorsInLibrary = [];
  semesterRows.forEach((row) => {
    if (row.majorId == null) return;
    if (majorsInLibrary.some((m) => m.majorId === row.majorId)) return;
    majorsInLibrary.push({
      majorId: row.majorId,
      majorName: row.majorName || `Major ${row.majorId}`,
    });
  });
  majorsInLibrary.sort((a, b) => a.majorName.localeCompare(b.majorName));
  const showMajorFilter = majorsInLibrary.length > 1;

  // Kỳ dùng chung (majorId null) thuộc về mọi ngành nên luôn hiện, không lọc bỏ.
  const grouped =
    showMajorFilter && filterMajorId != null
      ? semesterRows.filter(
          (row) => row.majorId == null || row.majorId === filterMajorId,
        )
      : semesterRows;

  const totalCourses = addedSubjects.length;
  const storageLabel = formatStorageBytes(totalStorageBytes);
  const maxStorageLabel = formatStorageBytes(maxStorageBytes);
  const storagePercent = storagePercentOf(totalStorageBytes, maxStorageBytes);
  // Lọc trùng theo subjectId, không theo tên: hai môn khác mã vẫn có thể trùng tên.
  const userSubjectIds = addedSubjects
    .map((us) => us.subjectId)
    .filter((id) => id != null);

  async function handleCourseCreated({ subject, semesterId }) {
    await userSubjectApi.add(userId, subject.subjectId, semesterId);
    setAllSemesters(prev => prev.map(sem => {
      const subjects = (sem.subjects ?? []).filter(item => item.subjectId !== subject.subjectId);
      if (sem.semesterId === semesterId) subjects.push(subject);
      return { ...sem, subjects };
    }));
    setFilterMajorId(null);
    addToLibrary(subject);
    setShowCreate(false);
    navigate("/student/library");
  }

  function addToLibrary(subject) {
    setAddedSubjects((prev) =>
      prev.some((a) => a.subjectId === subject.subjectId)
        ? prev
        : [
            ...prev,
            { subjectId: subject.subjectId, addedAt: new Date().toISOString() },
          ],
    );
  }

  function handleUploaded(doc, course) {
    setShowUpload(false);
    // The upload API adds the course to the user's Library and returns the converted file size.
    addToLibrary(course);
    const id = course.subjectId;
    const size = Number(doc.documentSize ?? 0);
    setDocCounts(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    setDocStorage(prev => ({ ...prev, [id]: (prev[id] ?? 0) + size }));
    setTotalFiles(prev => prev + 1);
    setTotalStorageBytes(prev => prev + size);
    if (course.majorId != null && course.majorId !== filterMajorId) setFilterMajorId(null);
    setUploaded({ doc, course });
  }

  // Normalized note.
  function handleDeleteSubject(subject) {
    setActionMenu(null);
    setConfirmModal({
      title: `Delete "${subject.subjectName}"?`,
      fileName: subject.subjectName,
      onConfirm: async () => {
        // Normalized note.
        // Normalized note.
        // Normalized note.
        await userSubjectApi.remove(userId, subject.subjectId);
        if (uploaded?.course.subjectId === subject.subjectId) setUploaded(null);

        // Normalized note.
        setAddedSubjects((prev) =>
          prev.filter((a) => a.subjectId !== subject.subjectId),
        );
        setTotalFiles((prev) => prev - (docCounts[subject.subjectId] ?? 0));
        setTotalStorageBytes(
          (prev) => prev - (docStorage[subject.subjectId] ?? 0),
        );
        setDocCounts((prev) => {
          const { [subject.subjectId]: _, ...rest } = prev;
          return rest;
        });
        setDocStorage((prev) => {
          const { [subject.subjectId]: _, ...rest } = prev;
          return rest;
        });

        // Normalized note.
        setConfirmModal(null);
      },
    });
  }

  return (
    <div className="student-stack p-7 bg-gray-50">
      {actionMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setActionMenu(null)}
        />
      )}

      {confirmModal && (
        <ConfirmModal
          danger
          title={confirmModal.title}
          fileName={confirmModal.fileName}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
        />
      )}

      {showUpload && (
        <LibraryUploadModal
          onClose={() => setShowUpload(false)}
          onUploaded={handleUploaded}
        />
      )}

      {showCreate && (
        <CreateCourseModal
          semesters={allSemesters}
          preferredMajorId={filterMajorId ?? selectedMajorId}
          userSubjectIds={userSubjectIds}
          onClose={() => setShowCreate(false)}
          onCreated={handleCourseCreated}
        />
      )}

      <PageHeader
        title="Library"
        description="My courses organized by semester."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {/* Chỉ hiện khi Library trải trên nhiều ngành. Một mục thì không lọc được
                gì, chỉ chiếm chỗ. Dropdown đặt cạnh nút chính cho khớp với Home. */}
            {showMajorFilter && (
              <MajorFilterDropdown
                majors={majorsInLibrary}
                selectedMajorId={filterMajorId}
                onSelect={setFilterMajorId}
              />
            )}
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl transition-colors"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Create course
            </button>
            <button
              onClick={() => setShowUpload(true)}
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50"
            >
              <Upload size={16} aria-hidden="true" />
              Upload Document
            </button>
          </div>
        }
      />

      {uploaded && (
        <div role="status" className="mb-5 flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
          <CheckCircle2 size={18} className="shrink-0" />
          <span className="flex-1 truncate">
            Uploaded <strong>{uploaded.doc.title}</strong> to {uploaded.course.subjectCode || uploaded.course.subjectName}
          </span>
          <button className="shrink-0 font-semibold hover:underline"
            onClick={() => navigate("/student/documents/" + uploaded.doc.documentId, { state: { doc: uploaded.doc } })}>
            View document
          </button>
          <button aria-label="Dismiss" onClick={() => setUploaded(null)}><X size={16} /></button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
        <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#4f46e5"
              strokeWidth="1.8"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <div>
            <span className="text-lg font-bold text-gray-900">
              {totalFiles}
            </span>
            <p className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              FILES
            </p>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-purple-50 flex items-center justify-center flex-shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#7c3aed"
              strokeWidth="1.8"
            >
              <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
            </svg>
          </div>
          <div className="flex-1">
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-bold text-gray-900">
                {storageLabel}
              </span>
              <span className="text-lg font-bold text-gray-400">/ {maxStorageLabel}</span>
            </div>
            <p className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              STORAGE USED
            </p>
            <div className="mt-1.5 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-500 rounded-full"
                style={{ width: storagePercent + "%" }}
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-purple-50 flex items-center justify-center flex-shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#7c3aed"
              strokeWidth="1.8"
            >
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div>
            <span className="text-lg font-bold text-gray-900">
              {totalCourses}
            </span>
            <p className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              COURSES
            </p>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#b45309"
              strokeWidth="1.8"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <div>
            <span className="text-lg font-bold text-gray-900">
              {totalGenerated}
            </span>
            <p className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              GENERATED
            </p>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="student-stack bg-white border border-gray-200 rounded-xl">
        <div className="grid grid-cols-[1fr_130px_100px_70px] px-5 py-3 bg-indigo-50 border-b border-indigo-100">
          <span className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
            SEMESTER &amp; COURSES
          </span>
          <span className="text-[11px] font-bold tracking-wider text-gray-400 uppercase text-center">
            COURSES
          </span>
          <span className="text-[11px] font-bold tracking-wider text-gray-400 uppercase text-center">
            FILES
          </span>
          <span className="text-[11px] font-bold tracking-wider text-gray-400 uppercase text-center">
            ACTION
          </span>
        </div>

        {loading ? (
          <div className="student-state text-gray-400 text-sm">
            Loading...
          </div>
        ) : loadError ? (
          <div className="student-state error-message" role="alert">{loadError}</div>
        ) : grouped.length === 0 ? (
          <div className="student-state text-gray-400">
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="mb-3 opacity-40"
            >
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            <p className="text-sm font-medium">No courses yet</p>
            <p className="text-xs mt-1">
              Upload a document to add its course, or create a course first.
            </p>
          </div>
        ) : (
          grouped.map(({ semesterName, semesterId, majorName, subjects }, i) => {
            const badge = SEMESTER_BADGE[semesterName] ?? {
              bg: "bg-gray-100",
              text: "text-gray-600",
              id: "S?",
            };
            const isMenuOpen = actionMenu?.semesterId === semesterId;
            return (
              <div
                // Theo semesterId chứ không theo tên: hai ngành đều có "Semester 5"
                // nên tên không phải danh tính duy nhất.
                key={semesterId}
                className={
                  "grid grid-cols-[1fr_130px_100px_70px] px-5 py-5 items-center hover:bg-gray-50 transition-colors" +
                  (i < grouped.length - 1 ? " border-b border-gray-200" : "")
                }
              >
                <div className="flex gap-4 items-start pr-8">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5 ${badge.bg} ${badge.text}`}
                  >
                    {badge.id}
                  </div>
                  <div className="flex-1">
                    <div className="mb-2">
                      <span className="text-base font-black text-indigo-600">
                        {semesterName}
                      </span>
                      {/* Mỗi ngành có bộ học kỳ riêng nên "Semester 5" xuất hiện nhiều
                          lần khi Library trải trên nhiều ngành. Ghi tên ngành để phân
                          biệt, thay vì gộp hai chương trình đào tạo khác nhau làm một. */}
                      {showMajorFilter && majorName && (
                        <span className="ml-2 px-2 py-0.5 rounded-md bg-gray-100 text-[11px] font-bold text-gray-500 align-middle">
                          {majorName}
                        </span>
                      )}
                    </div>
                    {subjects.length === 0 ? (
                      <p className="text-xs text-gray-400 italic">
                        No courses added yet.
                      </p>
                    ) : (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(6, max-content)",
                          gap: "6px 20px",
                        }}
                      >
                        {subjects.map((us) => (
                          <a
                            key={us.subjectId}
                            href="#"
                            onClick={(e) => {
                              e.preventDefault();
                              navigate("/student/library/" + encodeURIComponent(us.subjectName), {
                                state: {
                                  subjectId: us.subjectId,
                                  subjectName: us.subjectName,
                                  subjectCode: us.subjectCode,
                                  semesterName
                                }
                              });
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline transition-colors"
                          >
                            <span className="text-indigo-400">
                              <FolderIcon />
                            </span>
                            {us.subjectCode || us.subjectName}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-center items-center border-l border-gray-200 self-stretch py-2">
                  <span className="text-xl font-black text-red-500">
                    {subjects.length}
                  </span>
                </div>

                <div className="flex justify-center items-center border-l border-gray-200 self-stretch py-2">
                  <span className="text-xl font-black text-red-500">
                    {subjects.reduce((sum, us) => sum + (us.docCount ?? 0), 0)}
                  </span>
                </div>

                <div className="relative flex justify-center items-center border-l border-gray-200 self-stretch py-2">
                  <button aria-label="Semester actions" title="Semester actions" aria-expanded={isMenuOpen}
                    onClick={() =>
                      setActionMenu(
                        isMenuOpen ? null : { semesterId, step: "root" },
                      )
                    }
                    disabled={subjects.length === 0}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <MoreIcon />
                  </button>

                  {isMenuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-10 z-50 w-48 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden"
                    >
                      {actionMenu.step === "root" ? (
                        <button
                          onClick={() =>
                            setActionMenu({ semesterId, step: "subjects" })
                          }
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-red-500 hover:bg-red-50 transition-colors text-left"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          >
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          </svg>
                          Delete
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() =>
                              setActionMenu({ semesterId, step: "root" })
                            }
                            className="w-full flex items-center gap-1 px-4 py-2 text-xs text-gray-400 hover:text-indigo-600 border-b border-gray-100 transition-colors"
                          >
                            <svg
                              width="11"
                              height="11"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                            >
                              <polyline points="15 18 9 12 15 6" />
                            </svg>
                            Back
                          </button>
                          <div className="max-h-48 overflow-y-auto">
                            {subjects.map((us) => (
                              <button
                                key={us.subjectId}
                                onClick={() => handleDeleteSubject(us)}
                                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors text-left"
                              >
                                <span className="text-gray-400">
                                  <FolderIcon />
                                </span>
                                {us.subjectCode || us.subjectName}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}



