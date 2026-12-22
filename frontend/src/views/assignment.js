import { api } from '../api.js';
import { el, formRow, messageBox } from '../dom.js';
import { getCurrentUser, isInstructor } from '../state.js';
import { assignmentStatusLabel, formatDateTime, gradeLabel } from '../format.js';

function answerCell(submission) {
  if (submission.content) {
    return el('p', { className: 'answer-text', text: submission.content });
  }
  if (submission.url) {
    return el('a', {
      href: submission.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: submission.url,
    });
  }
  return el('span', { className: 'muted', text: '—' });
}

function studentSubmissionSection(assignment, submissions, refresh) {
  const submission = submissions[0];
  const hasLockedGrade = submission && submission.grade !== null && submission.grade !== undefined;

  const feedback = el('div');
  const content = el('textarea', { rows: 5, maxlength: 5000, placeholder: 'متن پاسخ' });
  const url = el('input', { type: 'url', maxlength: 2000, placeholder: 'https://…' });
  const form = el('form', { className: 'form' },
    el('h3', { text: submission ? 'ویرایش پاسخ' : 'ارسال پاسخ' }),
    el('p', { className: 'muted', text: 'فقط یکی از دو گزینه متن یا نشانی اینترنتی را پر کنید.' }),
    formRow('متن پاسخ', content),
    formRow('نشانی اینترنتی', url),
    el('button', { className: 'button', type: 'submit', text: 'ثبت پاسخ' }),
    feedback);

  if (submission) {
    content.value = submission.content || '';
    url.value = submission.url || '';
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.replaceChildren();
    const payload = {
      content: content.value.trim() ? content.value.trim() : null,
      url: url.value.trim() ? url.value.trim() : null,
    };
    try {
      await api.submit(assignment.id, payload);
      refresh();
    } catch (error) {
      feedback.replaceChildren(messageBox(error.message, 'error'));
    }
  });

  const remove = submission && !hasLockedGrade
    ? el('button', { className: 'button secondary', type: 'button', text: 'حذف پاسخ' })
    : null;
  if (remove) {
    remove.addEventListener('click', async () => {
      if (!window.confirm('پاسخ شما حذف شود؟')) {
        return;
      }
      remove.disabled = true;
      try {
        await api.deleteSubmission(submission.id);
        refresh();
      } catch (error) {
        remove.disabled = false;
        feedback.replaceChildren(messageBox(error.message, 'error'));
      }
    });
  }

  const existing = submission
    ? el('article', { className: 'panel' },
      el('h3', { text: 'پاسخ فعلی شما' }),
      answerCell(submission),
      el('p', { className: 'muted', text: `زمان ارسال: ${formatDateTime(submission.submittedAt)}` }),
      el('p', { className: 'muted', text: `نمره: ${gradeLabel(submission.grade, submission.letter)}` }),
      submission.feedback ? el('p', { text: `بازخورد استاد: ${submission.feedback}` }) : null,
      remove)
    : null;

  const formSection = hasLockedGrade
    ? messageBox('پاسخ شما نمره‌دهی شده است و قابل ویرایش نیست.', 'muted')
    : el('section', { className: 'panel' }, form);

  return el('div', {}, existing, formSection);
}

function instructorGradingSection(submissions, refresh) {
  if (submissions.length === 0) {
    return el('section', { className: 'panel' },
      el('h2', { text: 'پاسخ‌های دانشجویان' }),
      messageBox('هنوز پاسخی ارسال نشده است.', 'muted'));
  }

  const rows = submissions.map((submission) => {
    const feedback = el('div');
    const grade = el('input', {
      type: 'number',
      min: 0,
      max: 20,
      step: 1,
      value: submission.grade === null || submission.grade === undefined ? '' : submission.grade,
      className: 'grade-input',
    });
    const feedbackText = el('input', {
      type: 'text',
      maxlength: 2000,
      value: submission.feedback || '',
      placeholder: 'بازخورد',
      className: 'feedback-input',
    });
    const save = el('button', { className: 'button', type: 'button', text: 'ثبت نمره' });
    save.addEventListener('click', async () => {
      if (grade.value === '') {
        feedback.replaceChildren(messageBox('نمره را وارد کنید.', 'error'));
        return;
      }
      save.disabled = true;
      try {
        await api.gradeSubmission(submission.id, {
          grade: Number(grade.value),
          feedback: feedbackText.value.trim() ? feedbackText.value.trim() : null,
        });
        refresh();
      } catch (error) {
        save.disabled = false;
        feedback.replaceChildren(messageBox(error.message, 'error'));
      }
    });

    return el('tr', {},
      el('td', { text: submission.studentName }),
      el('td', {}, answerCell(submission)),
      el('td', { text: formatDateTime(submission.submittedAt) }),
      el('td', { text: gradeLabel(submission.grade, submission.letter) }),
      el('td', {},
        el('div', { className: 'grade-form' }, grade, feedbackText, save),
        feedback));
  });

  return el('section', { className: 'panel' },
    el('h2', { text: 'پاسخ‌های دانشجویان' }),
    el('div', { className: 'table-wrap' },
      el('table', {},
        el('thead', {}, el('tr', {},
          el('th', { text: 'دانشجو' }),
          el('th', { text: 'پاسخ' }),
          el('th', { text: 'زمان ارسال' }),
          el('th', { text: 'نمره' }),
          el('th', { text: 'نمره‌دهی' }))),
        el('tbody', {}, ...rows))));
}

export async function renderAssignment(route, refresh) {
  const assignment = await api.assignment(route.id);
  const submissions = await api.submissions(route.id);
  const instructor = isInstructor();
  const user = getCurrentUser();

  const page = el('section', { className: 'page' },
    el('div', { className: 'page-head' },
      el('div', {},
        el('p', { className: 'muted' },
          el('a', { href: `#/courses/${assignment.courseId}`, text: `بازگشت به درس ${assignment.courseTitle}` })),
        el('h2', { text: assignment.title }),
        el('p', { className: 'muted', text: `مهلت ارسال: ${formatDateTime(assignment.dueAt)}` })),
      el('span', {
        className: `badge ${assignment.status === 'PUBLISHED' ? 'badge-ok' : 'badge-draft'}`,
        text: assignmentStatusLabel(assignment.status),
      })),
    assignment.description ? el('p', { className: 'panel', text: assignment.description }) : null);

  if (instructor) {
    page.append(instructorGradingSection(submissions, refresh));
  } else if (user.role === 'STUDENT') {
    page.append(studentSubmissionSection(assignment, submissions, refresh));
  }

  return page;
}
