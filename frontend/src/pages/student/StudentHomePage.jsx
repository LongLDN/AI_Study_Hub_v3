import { useOutletContext, useNavigate } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader";
import { useState, useMemo, useEffect } from "react";
import { semesterApi } from "../../services/libraryApi";
import IntakeSelect from "../../components/student/IntakeSelect";
import MajorSelector from "../../components/student/MajorSelector";
import SemesterSelector, { ALL_SEMESTERS } from "../../components/student/SemesterSelector";

// ── Badge config per semester ────────────────────────────────
const SEMESTER_BADGE = {
  "Semester 0": { bg: "bg-yellow-100 dark:bg-amber-950/60", text: "text-yellow-700 dark:text-amber-300", id: "S0" },
  "Semester 1": { bg: "bg-cyan-100 dark:bg-cyan-950/60",   text: "text-cyan-600 dark:text-cyan-300",   id: "S1" },
  "Semester 2": { bg: "bg-orange-100 dark:bg-orange-950/60", text: "text-orange-600 dark:text-orange-300", id: "S2" },
  "Semester 3": { bg: "bg-green-100 dark:bg-emerald-950/60",  text: "text-green-600 dark:text-emerald-300",  id: "S3" },
  "Semester 4": { bg: "bg-purple-100 dark:bg-purple-950/60", text: "text-purple-600 dark:text-purple-300", id: "S4" },
  "Semester 5": { bg: "bg-blue-100 dark:bg-blue-950/60",   text: "text-blue-600 dark:text-blue-300",   id: "S5" },
  "Semester 6": { bg: "bg-pink-100 dark:bg-pink-950/60",   text: "text-pink-600 dark:text-pink-300",   id: "S6" },
  "Semester 7": { bg: "bg-indigo-100 dark:bg-indigo-950/60", text: "text-indigo-600 dark:text-indigo-300", id: "S7" },
  "Semester 8": { bg: "bg-red-100 dark:bg-rose-950/60",    text: "text-red-600 dark:text-rose-300",    id: "S8" },
  "Semester 9": { bg: "bg-teal-100 dark:bg-teal-950/60",   text: "text-teal-600 dark:text-teal-300",   id: "S9" },
};

const getSemesterNumber = (semester) => {
  const match = String(semester?.semesterName ?? "").match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
};

const FolderIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

const UserIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="8" r="4" fill="currentColor" opacity="0.6" />
    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
  </svg>
);

export default function StudentHomePage({ title = "Home" }) {
  const navigate = useNavigate();
  const outletCtx = useOutletContext() || {};
  const selectedMajorId = outletCtx.selectedMajorId;
  const [intakeId, setIntakeId] = useState(undefined);
  const [selectedSemester, setSelectedSemester] = useState(ALL_SEMESTERS);

  const [semesters, setSemesters] = useState([]);
  const [statsMap, setStatsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (selectedMajorId && intakeId === undefined) return;
    let active = true;
    setLoading(true);
    setSelectedSemester(ALL_SEMESTERS);
    setLoadError("");
    semesterApi.getAll(selectedMajorId, intakeId).then((data) => {
      if (!active) return;
      const sortedSemesters = [...(Array.isArray(data) ? data : [])].sort(
        (a, b) => getSemesterNumber(a) - getSemesterNumber(b),
      );

      const groups = [];
      const groupByName = new Map();

      sortedSemesters.forEach((sem) => {
        let group = groupByName.get(sem.semesterName);
        if (!group) {
          group = { semesterName: sem.semesterName, subjects: [], seenSubjectIds: new Set() };
          groupByName.set(sem.semesterName, group);
          groups.push(group);
        }
        (Array.isArray(sem.subjects) ? sem.subjects : []).forEach((sub) => {
          if (group.seenSubjectIds.has(sub.subjectId)) return;
          group.seenSubjectIds.add(sub.subjectId);
          group.subjects.push(sub);
        });
      });

      const nextStatsMap = {};
      groups.forEach((group) => {
        let totalFiles = 0;
        let recentDoc = null;

        group.subjects.forEach((sub) => {
          totalFiles += Number(sub.documentCount || 0);
          if (!sub.recentDocId) return;

          const candidate = {
            documentId: sub.recentDocId,
            subjectId: sub.subjectId,
            title: sub.recentDocTitle || sub.recentDocName || "Untitled document",
            documentName: sub.recentDocName,
            documentType: sub.recentDocType,
            uploadedAt: sub.recentDocUploadedAt,
            visibilityStatus: "PUBLIC",
          };

          if (
            !recentDoc ||
            new Date(candidate.uploadedAt).getTime() > new Date(recentDoc.uploadedAt).getTime()
          ) {
            recentDoc = candidate;
          }
        });

        nextStatsMap[group.semesterName] = { totalFiles, recentDoc };
      });

      setSemesters(groups);
      setStatsMap(nextStatsMap);
      setLoading(false);
    }).catch((err) => {
      if (!active) return;
      console.error("Failed to load home page data:", err);
      setLoadError("Failed to load semesters data. Please try again.");
      setLoading(false);
    });
    return () => { active = false; };

  }, [selectedMajorId, intakeId]);

  const availableSemesters = useMemo(
    () => semesters.map((s) => s.semesterName),
    [semesters],
  );

  const filtered = useMemo(() => {
    if (selectedSemester === ALL_SEMESTERS) return semesters;
    return semesters.filter((s) => s.semesterName === selectedSemester);
  }, [semesters, selectedSemester]);

  return (
    <div className="student-stack p-7 bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      <PageHeader
        title={title}
        description="Browse all courses organized by semester"
        action={
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            <MajorSelector
              selectedMajorId={selectedMajorId}
              onSelectMajor={(majorId) => {
                if (majorId === selectedMajorId) return;
                setLoading(true);
                setIntakeId(undefined);
                outletCtx.setSelectedMajorId?.(majorId);
              }}
            />
            {selectedMajorId && <IntakeSelect key={selectedMajorId} major={selectedMajorId} onBrowse={setIntakeId} />}
            <SemesterSelector
              selectedSemester={selectedSemester}
              onSelectSemester={setSelectedSemester}
              semesters={availableSemesters}
            />
          </div>
        }
      />


      <div className="student-stack bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden transition-colors">
        {/* Header row with optimized grid proportions: 1.4fr for courses, 110px for Courses count, 110px for Files count, 300px for Recent File */}
        <div className="grid grid-cols-[1.4fr_110px_110px_300px] px-6 py-3.5 border-b border-indigo-100 dark:border-slate-800 bg-indigo-50/70 dark:bg-slate-900/90 text-slate-500 dark:text-slate-400">
          <span className="text-[11px] font-extrabold tracking-wider uppercase">
            Semester &amp; Courses
          </span>
          <span className="text-[11px] font-extrabold tracking-wider uppercase text-center block">
            Courses
          </span>
          <span className="text-[11px] font-extrabold tracking-wider uppercase text-center block">
            Files
          </span>
          <span className="text-[11px] font-extrabold tracking-wider uppercase pl-6">
            Recent File
          </span>
        </div>

        {loading ? (
          <div className="student-state text-slate-400 text-sm">
            Loading courses...
          </div>
        ) : loadError ? (
          <div className="student-state text-slate-400">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mb-3 opacity-40">
              <circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" />
            </svg>
            <p className="error-message">{loadError}</p>
            <button onClick={() => window.location.reload()} className="mt-3 text-xs text-indigo-500 dark:text-indigo-400 hover:underline">
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="student-state text-slate-400">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mb-3 opacity-40">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
            <p className="text-sm font-medium">No courses found</p>
            <button onClick={() => setSelectedSemester(ALL_SEMESTERS)} className="mt-3 text-xs text-indigo-500 dark:text-indigo-400 hover:underline">
              Clear filters
            </button>
          </div>
        ) : (
          filtered.map((sem, i) => {
            const badge = SEMESTER_BADGE[sem.semesterName] ?? {
              bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-300",
              id: "S" + i,
            };
            const stats = statsMap[sem.semesterName];
            const subjects = sem.subjects ?? [];

            return (
              <div
                key={sem.semesterName}
                className={
                  "grid grid-cols-[1.4fr_110px_110px_300px] px-6 py-5 items-center hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors" +
                  (i < filtered.length - 1 ? " border-b border-slate-200/80 dark:border-slate-800" : "")
                }
              >
                {/* Col 1 — Semester label + balanced course tag pills */}
                <div className="flex gap-4 items-start pr-8 text-left">
                  <div className={`w-11 h-11 rounded-xl ${badge.bg} ${badge.text} flex items-center justify-center text-xs font-black flex-shrink-0 shadow-sm mt-0.5`}>
                    {badge.id}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-black text-indigo-600 dark:text-indigo-300 mb-2 tracking-tight">
                      {sem.semesterName}
                    </div>
                    {subjects.length === 0 ? (
                      <span className="text-xs text-slate-400 dark:text-slate-400">No courses yet</span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {subjects.map((sub) => (
                          <a
                            key={sub.subjectId}
                            href="#"
                            onClick={(e) => {
                              e.preventDefault();
                              navigate('/student/courses/' + encodeURIComponent(sub.subjectName), {
                                state: { subjectId: sub.subjectId, semesterName: sem.semesterName },
                              });
                            }}
                            title={sub.subjectName}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 hover:border-indigo-300 dark:hover:border-indigo-600 transition-all"
                          >
                            <span className="text-indigo-500 dark:text-indigo-400"><FolderIcon /></span>
                            {sub.subjectCode || sub.subjectName}
                            {sub.adjustment && <small>{sub.adjustment}</small>}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Col 2 — Number of courses */}
                <div className="w-full flex justify-center items-center border-l border-slate-200/80 dark:border-slate-800 self-stretch py-2">
                  <span className="text-lg font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1 rounded-full border border-indigo-100 dark:border-indigo-800/40">
                    {subjects.length}
                  </span>
                </div>

                {/* Col 3 — Number of files */}
                <div className="w-full flex justify-center items-center border-l border-slate-200/80 dark:border-slate-800 self-stretch py-2">
                  <span className="text-lg font-black text-slate-700 dark:text-slate-200">
                    {typeof stats?.totalFiles === "number"
                      ? stats.totalFiles.toLocaleString()
                      : stats?.totalFiles != null
                      ? String(stats.totalFiles)
                      : "0"}
                  </span>
                </div>

                {/* Col 4 — Recent file */}
                <div className="flex items-center gap-3 pl-6 border-l border-slate-200/80 dark:border-slate-800 self-stretch py-2 overflow-hidden">
                  <div className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0 shadow-sm">
                    <UserIcon />
                  </div>
                  {stats?.recentDoc ? (
                    <button
                      onClick={() =>
                        navigate("/student/documents/" + stats.recentDoc.documentId, {
                          state: { doc: stats.recentDoc },
                        })
                      }
                      className="flex flex-col text-left hover:opacity-80 transition-opacity min-w-0 flex-1"
                    >
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-300 leading-snug truncate hover:underline">
                        {stats.recentDoc.title || stats.recentDoc.documentName || "Untitled document"}
                      </span>
                      <span className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">
                        {stats.recentDoc.uploadedAt && !isNaN(new Date(stats.recentDoc.uploadedAt).getTime())
                          ? new Date(stats.recentDoc.uploadedAt).toLocaleDateString("vi-VN")
                          : "Recently"}
                      </span>
                    </button>
                  ) : (
                    <span className="text-sm font-medium text-slate-400 dark:text-slate-400 leading-snug">
                      No files yet
                    </span>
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
