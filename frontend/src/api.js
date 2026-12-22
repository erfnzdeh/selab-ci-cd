const API_BASE = '/api';
const USER_STORAGE_KEY = 'selab.demoUserId';

export function storedUserId() {
  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function storeUserId(userId) {
  if (userId === null || userId === undefined) {
    window.localStorage.removeItem(USER_STORAGE_KEY);
  } else {
    window.localStorage.setItem(USER_STORAGE_KEY, String(userId));
  }
}

async function request(path, options = {}) {
  const { method = 'GET', body } = options;
  const headers = {};
  const userId = storedUserId();
  if (userId !== null) {
    headers['X-Demo-User-Id'] = String(userId);
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw new Error('ارتباط با سرور برقرار نشد');
  }
  if (!response.ok) {
    let message = 'درخواست با خطا مواجه شد';
    try {
      const payload = await response.json();
      if (payload && payload.message) {
        message = payload.message;
      }
    } catch (error) {
      // Keep the generic Persian message.
    }
    throw new Error(message);
  }
  if (response.status === 204) {
    return null;
  }
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  return response.json();
}

export const api = {
  whoami: () => request('/whoami'),
  users: () => request('/users'),
  courses: () => request('/courses'),
  course: (courseId) => request(`/courses/${courseId}`),
  createCourse: (payload) => request('/courses', { method: 'POST', body: payload }),
  publishCourse: (courseId) => request(`/courses/${courseId}/publish`, { method: 'POST' }),
  enroll: (courseId) => request(`/courses/${courseId}/enrollments`, { method: 'POST' }),
  announcements: (courseId) => request(`/courses/${courseId}/announcements`),
  createAnnouncement: (courseId, payload) =>
    request(`/courses/${courseId}/announcements`, { method: 'POST', body: payload }),
  assignments: (courseId) => request(`/courses/${courseId}/assignments`),
  createAssignment: (courseId, payload) =>
    request(`/courses/${courseId}/assignments`, { method: 'POST', body: payload }),
  assignment: (assignmentId) => request(`/assignments/${assignmentId}`),
  publishAssignment: (assignmentId) =>
    request(`/assignments/${assignmentId}/publish`, { method: 'POST' }),
  submissions: (assignmentId) => request(`/assignments/${assignmentId}/submissions`),
  submit: (assignmentId, payload) =>
    request(`/assignments/${assignmentId}/submissions`, { method: 'POST', body: payload }),
  gradeSubmission: (submissionId, payload) =>
    request(`/submissions/${submissionId}/grade`, { method: 'PATCH', body: payload }),
  deleteSubmission: (submissionId) => request(`/submissions/${submissionId}`, { method: 'DELETE' }),
  mySubmissions: () => request('/me/submissions'),
  reports: () => request('/reports/overview'),
};
