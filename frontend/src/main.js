import { loadUsers, getUsers, getCurrentUser, selectUser, isStudent } from './state.js';
import { el, messageBox } from './dom.js';
import { api } from './api.js';
import { roleLabel, versionLabel } from './format.js';
import { renderCourses } from './views/courses.js';
import { renderCourse } from './views/course.js';
import { renderAssignment } from './views/assignment.js';
import { renderGrades } from './views/grades.js';
import { renderReports } from './views/reports.js';

const appRoot = document.getElementById('app');
const navRoot = document.getElementById('main-nav');
const userSelect = document.getElementById('demo-user');

function parseRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts.length === 0 || parts[0] === 'courses') {
    return parts.length > 1 ? { name: 'course', id: Number(parts[1]) } : { name: 'courses' };
  }
  if (parts[0] === 'assignments' && parts.length > 1) {
    return { name: 'assignment', id: Number(parts[1]) };
  }
  if (parts[0] === 'grades') {
    return { name: 'grades' };
  }
  if (parts[0] === 'reports') {
    return { name: 'reports' };
  }
  return { name: 'courses' };
}

function navLink(hash, label, active) {
  return el('a', {
    href: hash,
    className: active ? 'nav-link active' : 'nav-link',
    text: label,
  });
}

function renderNav() {
  const user = getCurrentUser();
  const route = parseRoute();
  const links = [
    navLink('#/courses', 'درس‌ها', route.name === 'courses' || route.name === 'course'),
    navLink('#/reports', 'گزارش‌ها', route.name === 'reports'),
  ];
  if (user && user.role === 'STUDENT') {
    links.push(navLink('#/grades', 'نمرات من', route.name === 'grades'));
  }
  navRoot.replaceChildren(...links);
}

function renderUserSelect() {
  const options = getUsers().map((user) => el('option', {
    value: user.id,
    text: `${user.fullName} — ${roleLabel(user.role)}`,
  }));
  userSelect.replaceChildren(...options);
  const current = getCurrentUser();
  if (current) {
    userSelect.value = String(current.id);
  }
}

async function renderRoute() {
  renderNav();
  const route = parseRoute();
  appRoot.replaceChildren(messageBox('در حال بارگذاری…', 'muted'));
  try {
    let view;
    if (route.name === 'course') {
      view = await renderCourse(route, renderRoute);
    } else if (route.name === 'assignment') {
      view = await renderAssignment(route, renderRoute);
    } else if (route.name === 'grades') {
      view = await renderGrades(route, renderRoute);
    } else if (route.name === 'reports') {
      view = await renderReports(route, renderRoute);
    } else {
      view = await renderCourses(route, renderRoute);
    }
    appRoot.replaceChildren(view);
  } catch (error) {
    appRoot.replaceChildren(messageBox(error.message, 'error'));
  }
}

async function showVersion() {
  try {
    const { version } = await api.whoami();
    document.getElementById('app-version').textContent = versionLabel(version);
  } catch (error) {
    // The page works without it.
  }
}

async function boot() {
  showVersion();
  try {
    await loadUsers();
  } catch (error) {
    appRoot.replaceChildren(messageBox(error.message, 'error'));
    return;
  }
  if (getUsers().length === 0) {
    appRoot.replaceChildren(messageBox('کاربر آزمایشی ثبت نشده است.', 'error'));
    return;
  }
  renderUserSelect();
  userSelect.addEventListener('change', () => {
    selectUser(userSelect.value);
    renderRoute();
  });
  window.addEventListener('hashchange', renderRoute);
  if (!window.location.hash) {
    window.location.hash = '#/courses';
  }
  renderRoute();
  if (isStudent()) {
    document.body.dataset.role = 'student';
  }
}

boot();
