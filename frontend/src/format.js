export function formatDateTime(value) {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function courseStatusLabel(status) {
  return status === 'PUBLISHED' ? 'منتشرشده' : 'پیش‌نویس';
}

export function assignmentStatusLabel(status) {
  return status === 'PUBLISHED' ? 'منتشرشده' : 'پیش‌نویس';
}

export function roleLabel(role) {
  return role === 'INSTRUCTOR' ? 'استاد' : 'دانشجو';
}

// A commit SHA in the short form Git shows; other names stay as they are.
export function versionLabel(version) {
  return /^[0-9a-f]{40}$/.test(version) ? version.slice(0, 7) : version;
}

export function gradeLabel(grade, letter) {
  if (grade === null || grade === undefined) {
    return 'نمره‌داده‌نشده';
  }
  return letter ? `${grade} (${letter})` : String(grade);
}
