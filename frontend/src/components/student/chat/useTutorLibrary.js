import { useEffect, useMemo, useState } from 'react';
import { getDefaultAiUserId } from '../../../services/aiChatService';
import { documentApi, libraryApi, semesterApi } from '../../../services/libraryApi';
import { mergeLibraryCourses } from '../../../utils/libraryCourses';

export function getCourseSubjectIds(courses) {
  return [...new Set(courses.flatMap(course => course.subjectIds?.length
    ? course.subjectIds : [course.subjectId ?? course.id]).map(Number).filter(Number.isFinite))];
}

export function tutorDocument(doc, userId, fromShared = false) {
  if (!doc || doc.deletedAt || doc.deleted_at) return null;
  const isShared = fromShared && doc.status === 'ACTIVE' && Number(doc.sharedToUserId) === userId;
  if (fromShared && !isShared) return null;
  const isMine = Number(doc.userId ?? doc.user_id ?? doc.ownerUserId) === userId;
  const isPublic = String(doc.visibilityStatus ?? doc.visibility_status).toUpperCase() === 'PUBLIC';
  const documentId = Number(doc.documentId ?? doc.document_id);
  if ((!isMine && !isPublic && !isShared) || !Number.isFinite(documentId)) return null;
  return {
    documentId, isMine, isPublic, isShared,
    title: doc.title ?? doc.documentTitle,
    summaryStatus: doc.summaryStatus ?? doc.summary_status,
    documentName: doc.documentName ?? doc.document_name ?? doc.fileName,
    subjectId: Number(doc.subjectId ?? doc.subject_id)
  };
}

function tutorCourses(home, library, owned, shared) {
  const mine = new Set(owned.map(file => file.subjectId));
  const sharedIds = new Set(shared.map(file => file.subjectId));
  const homeIds = new Set();
  const courses = new Map();
  for (const [semesters, fromHome] of [[library, false], [home, true]]) {
    for (const semester of semesters || []) {
      for (const subject of semester.subjects || []) {
        const id = Number(subject.subjectId);
        if (fromHome) homeIds.add(id);
        else if (subject.added || subject.documentCount > 0) mine.add(id);
        if (!fromHome && !mine.has(id) && !sharedIds.has(id)) continue;
        if (!courses.has(id)) courses.set(id, {
          id, subjectId: id, code: subject.subjectCode || subject.subjectName,
          name: subject.subjectName, semester: semester.semesterName
        });
      }
    }
  }
  for (const id of sharedIds) {
    if (!courses.has(id)) courses.set(id, { id, subjectId: id, code: `SUB-${id}`, name: 'Shared with me' });
  }
  return mergeLibraryCourses([...courses.values()]).map(course => ({
    ...course,
    inHome: course.subjectIds.some(id => homeIds.has(id)),
    inLibrary: course.subjectIds.some(id => mine.has(id)),
    inShared: course.subjectIds.some(id => sharedIds.has(id))
  }));
}

export default function useTutorLibrary(selectedCourses) {
  const userId = getDefaultAiUserId();
  const [libraryCourses, setCourses] = useState([]);
  const [libraryCoursesError, setCoursesError] = useState('');
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [published, setPublished] = useState([]);
  const [libraryDocumentsLoading, setLoading] = useState(false);
  const [libraryDocumentsError, setDocumentsError] = useState('');
  const subjectIds = useMemo(() => getCourseSubjectIds(selectedCourses), [selectedCourses]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      semesterApi.getAll(), libraryApi.getOverview(userId), documentApi.getByUser(userId),
      documentApi.getSharedWithMe()
    ]).then(([home, library, files, incoming]) => {
      if (!active) return;
      const ownFiles = (files.value || []).map(doc => tutorDocument(doc, userId)).filter(doc => doc?.isMine);
      const sharedFiles = (incoming.value || []).map(doc => tutorDocument(doc, userId, true))
        .filter(doc => doc && Number.isFinite(doc.subjectId));
      setOwned(ownFiles);
      setShared(sharedFiles);
      setCourses(tutorCourses(home.value, library.value?.semesters, ownFiles, sharedFiles));
      setCoursesError([home, library, files, incoming].some(res => res.status === 'rejected')
        ? 'Some document sources could not be loaded.' : '');
      setCatalogReady(true);
    });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    let active = true;
    setPublished([]);
    setDocumentsError('');
    setLoading(subjectIds.length > 0);
    if (!subjectIds.length) return;
    Promise.allSettled(subjectIds.map(id => documentApi.getPublicBySubject(id))).then(results => {
      if (!active) return;
      const publicFiles = results.flatMap(result => result.value || [])
        .map(doc => tutorDocument(doc, userId)).filter(doc => doc?.isPublic);
      setPublished(publicFiles);
      if (results.some(res => res.status === 'rejected')) {
        setDocumentsError('Some public documents could not be loaded.');
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [subjectIds, userId]);

  const libraryDocuments = useMemo(() => {
    const byId = new Map([...owned, ...published].map(doc => [doc.documentId, doc]));
    for (const doc of shared) {
      const existing = byId.get(doc.documentId);
      byId.set(doc.documentId, existing ? { ...existing, isShared: true } : doc);
    }
    return [...byId.values()];
  }, [owned, published, shared]);
  const selectedSubjectDocuments = libraryDocuments.filter(doc => subjectIds.includes(doc.subjectId));
  return { libraryCourses, libraryCoursesError, libraryDocuments, selectedSubjectDocuments, catalogReady,
    libraryDocumentsLoading, libraryDocumentsError };
}
