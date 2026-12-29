import { API_BASE_URL } from "../config/api";

async function request(path, options = {}) {
  const token = localStorage.getItem('token');
  const normalizedPath = path.startsWith('/api/')
    ? path.slice(4)
    : path.startsWith('/')
      ? path
      : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    let errorBody = {};
    try { errorBody = errorText ? JSON.parse(errorText) : {}; } catch { errorBody = { message: errorText }; }
    throw new Error(
      errorBody.message ||
        errorBody.error ||
        (response.status >= 500
          ? 'Something went wrong. Please try again later.'
          : 'Request failed.'),
    );
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export const adminService = {
  discardDraft: id => request('/api/admin/curricula/' + id + '/draft', { method: 'DELETE' }),
  reassignIntake: (id, version) => request('/api/admin/curricula/intakes/' + id + '/version/' + version, { method: 'PUT' }),
  curricula: major => request('/api/admin/curricula/' + major),
  saveVersion: (major, data) => request('/api/admin/curricula/' + major, { method: 'POST', body: JSON.stringify(data) }),
  archiveVersion: id => request('/api/admin/curricula/' + id + '/archive', { method: 'PUT' }),
  deleteVersion: id => request('/api/admin/curricula/versions/' + id, { method: 'DELETE' }),
  updateIntake: (major,id,data) => request('/api/admin/curricula/' + major + '/intakes/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  deleteIntake: id => request('/api/admin/curricula/intakes/' + id, { method: 'DELETE' }),
  createIntake: (major, data) => request('/api/admin/curricula/' + major + '/intakes', { method: 'POST', body: JSON.stringify(data) }),
  assignIntake: (user, intakeId) => request('/api/admin/curricula/students/' + user, { method: 'PUT', body: JSON.stringify({ intakeId }) }),
  adjustStudyPlan: (user, data) => request('/api/admin/curricula/students/' + user + '/adjustment', { method: 'PUT', body: JSON.stringify(data) }),
  getLibraryPlacements: () => request('/api/admin/library/placements'),
  saveLibraryPlacement: (id, semesterName) => request('/api/admin/library/placements/' + id, {
    method: 'PUT', body: JSON.stringify({ semesterName }),
  }),
  getAiTasks: () => request('/api/admin/ai-routing/tasks'),
  saveAiTasks: data => request('/api/admin/ai-routing/tasks', { method: 'PUT', body: JSON.stringify(data) }),
  getAiModels: () => request('/api/admin/ai-routing/models'),
  validateAiModel: data => request('/api/admin/ai-routing/models/validate', { method:'POST', body:JSON.stringify(data) }),
  testAiModel: (data, signal) => request('/api/admin/ai-routing/models/test', { signal, method:'POST', body:JSON.stringify(data) }),
  saveAiModel: data => request('/api/admin/ai-routing/models', { method:'PUT', body:JSON.stringify(data) }),
  deleteAiModel: data => request('/api/admin/ai-routing/models', { method:'DELETE', body:JSON.stringify(data) }),
  getDashboard: async () => request('/api/admin/dashboard'),
  getStorageSettings: async () => request('/api/admin/storage-settings'),
  saveStorageSettings: async (data) => request('/api/admin/storage-settings', {
    method: 'PUT', body: JSON.stringify(data),
  }),
  getDriveAuthorizationUrl: async () => request('/api/admin/storage-settings/google/authorization-url'),

  // Centralized System Settings & Integrations
  getSystemSettings: async () => request('/api/admin/system-settings'),
  getCategorySettings: async (category) => request(`/api/admin/system-settings/${category}`),
  updateCategorySettings: async (category, data) => request(`/api/admin/system-settings/${category}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  resetCategorySettings: async (category) => request(`/api/admin/system-settings/${category}/reset`, {
    method: 'POST',
  }),
  testPayosSettings: async (data) => request('/api/admin/system-settings/payos/test', {
    method: 'POST',
    body: JSON.stringify(data || {}),
  }),
  testEmailSettings: async (data) => request('/api/admin/system-settings/email/test', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  testSupabaseSettings: async (data) => request('/api/admin/system-settings/supabase/test', {
    method: 'POST',
    body: JSON.stringify(data || {}),
  }),
  testCloudflareSettings: async (data) => request('/api/admin/system-settings/cloudflare/test', {
    method: 'POST',
    body: JSON.stringify(data || {}),
  }),
  testPromptSettings: async (data) => request('/api/admin/system-settings/prompts/test', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  getConversations: async () => request('/api/admin/conversations'),
  getConversation: async (id) => request(`/api/admin/conversations/${id}`),
  getUsers: async (searchTerm = '') => {
    const query = searchTerm ? `?q=${encodeURIComponent(searchTerm)}` : '';
    return request(`/api/admin/users${query}`);
  },
  createUser: async (user) => request('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(user),
  }),
  updateUser: async (id, user) => request(`/api/admin/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(user),
  }),
  deleteUser: async (id) => request(`/api/admin/users/${id}`, {
    method: 'DELETE',
  }),
  // Major management
  getMajors: async () => request('/api/admin/majors'),
  createMajor: async (major) => request('/api/admin/majors', {
    method: 'POST',
    body: JSON.stringify({ name: major.name, description: major.description }),
  }),
  updateMajor: async (id, major) => request(`/api/admin/majors/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: major.name, description: major.description }),
  }),
  deleteMajor: async (id) => request(`/api/admin/majors/${id}`, {
    method: 'DELETE',
  }),
  getSemestersByMajor: async (majorId) => request(`/api/admin/majors/${majorId}/semesters`),
  createSemesterForMajor: async (majorId, semester) => request(`/api/admin/library/semesters`, {
    method: 'POST',
    body: JSON.stringify({ name: semester.name, majorId }),
  }),
  updateSemester: async (id, semester) => request(`/api/admin/library/semesters/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: semester.name }),
  }),
  deleteSemester: async (id) => request(`/api/admin/library/semesters/${id}`, {
    method: 'DELETE',
  }),

  getLibrarySemesters: async () => request('/api/admin/library/semesters'),
  createLibrarySemester: async (semester) => request('/api/admin/library/semesters', {
    method: 'POST',
    body: JSON.stringify({ name: semester.name }),
  }),
  updateLibrarySemester: async (id, semester) => request(`/api/admin/library/semesters/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: semester.name }),
  }),
  deleteLibrarySemester: async (id) => request(`/api/admin/library/semesters/${id}`, {
    method: 'DELETE',
  }),
  getLibraryCourses: async (semesterId) => request(`/api/admin/library/semesters/${semesterId}/courses`),
  createLibraryCourse: async (semesterId, course) => request(`/api/admin/library/semesters/${semesterId}/courses`, {
    method: 'POST',
    body: JSON.stringify(course),
  }),
  updateLibraryCourse: async (courseId, course) => request(`/api/admin/library/courses/${courseId}`, {
    method: 'PUT',
    body: JSON.stringify(course),
  }),
  deleteLibraryCourse: async (courseId, deleteDocuments = false) => request(`/api/admin/library/courses/${courseId}?deleteDocuments=${deleteDocuments ? 'true' : 'false'}`, {
    method: 'DELETE',
  }),
  getDocuments: async () => request('/api/admin/document-management'),
  getDocumentsBySubject: async (subjectId) => request(`/api/admin/library/courses/${subjectId}/documents`),
  getDocumentTrash: async () => request('/api/admin/documents/trash'),
  restoreDocumentFromTrash: async (id) => request(`/api/admin/documents/trash/${id}/restore`, {
    method: 'POST',
  }),
  purgeDocumentFromTrash: async (id) => request(`/api/admin/documents/trash/${id}`, {
    method: 'DELETE',
  }),
  updateDocument: async (id, data) => request(`/api/admin/document-management/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  updateDocumentStatus: async (id, status, rejectReason = '') => request(`/api/admin/document-management/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status, rejectReason }),
  }),
  deleteDocument: async (id) => request(`/api/admin/document-management/${id}`, {
    method: 'DELETE',
  }),
  getPracticeTests: async () => request('/api/admin/practice-tests'),
  getPracticeTestQuestions: async (testId) => request(`/api/admin/practice-tests/${testId}/questions`),
  updatePracticeTestQuestion: async (testId, questionId, data) => request(`/api/admin/practice-tests/${testId}/questions/${questionId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  deletePracticeTest: async (testId) => request(`/api/admin/practice-tests/${testId}`, {
    method: 'DELETE',
  }),
  getPracticeReviewQueue: async () => request('/api/admin/practice-review-queue'),
  updatePracticeReviewQueueItem: async (id, item) => request(`/api/admin/practice-review-queue/${id}`, {
    method: 'PUT',
    body: JSON.stringify(item),
  }),
  resolvePracticeReviewQueueItem: async (id, status) => request(`/api/admin/practice-review-queue/${id}/resolve`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  }),
  getPayments: async () => request('/api/admin/payments'),
  createPaymentPlan: async (data) => request('/api/admin/plans', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  updatePaymentPlan: async (plan, data) => request(`/api/admin/plans/${plan}/versions`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  deletePaymentPlan: async (plan) => request(`/api/admin/plans/${plan}`, {
    method: 'DELETE',
  }),
  setStarterPlan: id => request('/api/admin/plans/starter/' + id, { method: 'PUT' }),
  getPlanVersions: async () => request('/api/admin/plans'),
  getPlanAudiences: planId => request(`/api/admin/plans/${planId}/audiences`),
  getPlanSubscriptions: async () => request('/api/admin/plans/subscriptions'),
  getPlanVersionSubscribers: async (versionId) => request(`/api/admin/plans/versions/${versionId}/subscribers`),
  // Omit subscriptionIds to migrate every subscriber still on this version.
  migratePlanVersion: async (versionId, subscriptionIds) => request(`/api/admin/plans/versions/${versionId}/migrate`, {
    method: 'POST',
    body: JSON.stringify(subscriptionIds ? { subscriptionIds } : {}),
  }),
  updateRenewalPolicy: async (subscriptionId, policy) => request(`/api/admin/plans/subscriptions/${subscriptionId}/renewal-policy`, {
    method: 'PATCH',
    body: JSON.stringify({ policy }),
  }),
  getNotifications: async () => request('/api/admin/notifications'),
  sendNotification: async (data) => request('/api/admin/notifications', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  updateNotification: async (id, data) => request(`/api/admin/notifications/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  deleteNotification: async (id) => request(`/api/admin/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }),
  getReviewQueue: async () => Promise.resolve([]),
};
