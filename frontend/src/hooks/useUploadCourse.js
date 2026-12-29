import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { libraryApi, semesterApi } from "../services/libraryApi";
import { suggestCourses } from "../utils/courseSuggestions";

export default function useUploadCourse(userId, currentCourse) {
  const majorId = useOutletContext()?.userProfile?.majorId;
  const [overview, setOverview] = useState(null);
  const [file, setFile] = useState(null);
  const [customTitle, setCustomTitle] = useState(null);
  const [manualId, setManualId] = useState(null);
  const title = customTitle ?? (file?.name || "").replace(/\.[^.]+$/, "").trim();

  useEffect(() => {
    let cancelled = false;
    libraryApi.getOverview(userId)
      // A quota lookup failure should not prevent a manual course selection.
      .catch(async () => ({ semesters: await semesterApi.getAll() }))
      .catch(() => ({ semesters: [] }))
      .then(data => {
        if (!cancelled) setOverview(data);
      });
    return () => { cancelled = true; };
  }, [userId]);

  const courses = useMemo(() => {
    const byId = new Map();
    for (const semester of overview?.semesters ?? []) {
      for (const subject of semester.subjects ?? []) {
        if (!byId.has(subject.subjectId)) {
          byId.set(subject.subjectId, {
            ...subject, semesterName: semester.semesterName, majorId: semester.majorId,
          });
        }
      }
    }
    // Keep the visible selection and upload destination aligned even with a partial catalog.
    if (currentCourse && !byId.has(currentCourse.subjectId)) {
      byId.set(currentCourse.subjectId, currentCourse);
    }
    return [...byId.values()].sort((a, b) =>
      (a.subjectCode || "").localeCompare(b.subjectCode || "")
    );
  }, [overview, currentCourse]);

  const { autoSelectId, suggestions } = useMemo(
    () => suggestCourses(courses, { fileName: file?.name, title, majorId }),
    [courses, file, title, majorId],
  );
  const subjectId = manualId ?? currentCourse?.subjectId ?? autoSelectId ?? "";
  const selected = courses.find(course => course.subjectId === subjectId);

  function pickFile(next) {
    if (!next) return;
    setFile(next);
    if (!customTitle?.trim()) setCustomTitle(null);
  }

  return {
    file, pickFile, title, setTitle: setCustomTitle, subjectId, selected,
    quota: overview?.maxStorageBytes == null ? null : {
      usedBytes: Number(overview.totalStorageBytes ?? 0),
      maxBytes: Number(overview.maxStorageBytes),
    },
    picker: {
      courses, selected, suggestions, autoSelectId, onSelect: setManualId,
      loading: !overview, hasFile: !!file, manual: manualId !== null,
    },
  };
}
