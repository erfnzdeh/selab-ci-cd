import { api } from '../api.js';
import { el, formRow, messageBox } from '../dom.js';
import { getCurrentUser, isInstructor } from '../state.js';
import { assignmentStatusLabel, courseStatusLabel, formatDateTime } from '../format.js';

function enrollPanel(course, refresh) {
  if (getCurrentUser().role !== 'STUDENT' || course.enrolled || course.status !== 'PUBLISHED') {
    return null;
  }
  const feedback = el('div');
  const button = el('button', { className: 'button', type: 'button', text: 'ثبت‌نام در این درس' });
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await api.enroll(course.id);
      refresh();
    } catch (error) {
      button.disabled = false;
      feedback.replaceChildren(messageBox(error.message, 'error'));
    }
  });
  return el('div', { className: 'panel' },
    el('h3', { text: 'ثبت‌نام' }),
    el('p', { className: 'muted', text: 'برای دیدن تکالیف و دریافت نمره، در این درس ثبت‌نام کنید.' }),
    button, feedback);
}

function announcementPanel(announcements) {
  const items = announcements.length === 0
    ? [messageBox('اعلانی ثبت نشده است.', 'muted')]
    : announcements.map((announcement) => el('article', { className: 'announcement' },
      el('div', { className: 'card-head' },
        el('h3', { text: announcement.title }),
        el('span', { className: 'muted', text: formatDateTime(announcement.createdAt) })),
      el('p', { text: announcement.body }),
      el('p', { className: 'muted', text: announcement.audienceSummary })));
  return el('section', { className: 'panel' }, el('h2', { text: 'اعلان‌ها' }), ...items);
}

function announcementForm(courseId, refresh) {
  const title = el('input', { type: 'text', required: true, maxlength: 200, placeholder: 'عنوان اعلان' });
  const body = el('textarea', { required: true, rows: 4, maxlength: 4000, placeholder: 'متن اعلان' });
  const feedback = el('div');
  const form = el('form', { className: 'form' },
    el('h3', { text: 'ثبت اعلان جدید' }),
    formRow('عنوان', title),
    formRow('متن', body),
    el('button', { className: 'button', type: 'submit', text: 'ثبت اعلان' }),
    feedback);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.replaceChildren();
    try {
      await api.createAnnouncement(courseId, { title: title.value.trim(), body: body.value.trim() });
      refresh();
    } catch (error) {
      feedback.replaceChildren(messageBox(error.message, 'error'));
    }
  });
  return form;
}

function assignmentForm(courseId, refresh) {
  const title = el('input', { type: 'text', required: true, maxlength: 200, placeholder: 'عنوان تکلیف' });
  const description = el('textarea', { rows: 3, maxlength: 2000, placeholder: 'توضیحات تکلیف' });
  const dueAt = el('input', { type: 'datetime-local', required: true });
  const feedback = el('div');
  const form = el('form', { className: 'form' },
    el('h3', { text: 'ایجاد تکلیف جدید' }),
    el('p', { className: 'muted', text: 'تکلیف ابتدا پیش‌نویس است و پس از انتشار برای دانشجویان دیده می‌شود.' }),
    formRow('عنوان', title),
    formRow('توضیحات', description),
    formRow('مهلت ارسال', dueAt),
    el('button', { className: 'button', type: 'submit', text: 'ایجاد تکلیف' }),
    feedback);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.replaceChildren();
    try {
      await api.createAssignment(courseId, {
        title: title.value.trim(),
        description: description.value.trim(),
        dueAt: new Date(dueAt.value).toISOString(),
      });
      refresh();
    } catch (error) {
      feedback.replaceChildren(messageBox(error.message, 'error'));
    }
  });
  return form;
}

function assignmentList(course, assignments, refresh) {
  const instructor = isInstructor();

  if (assignments.length === 0) {
    return el('section', { className: 'panel' },
      el('h2', { text: 'تکالیف' }),
      messageBox(instructor ? 'هنوز تکلیفی ساخته نشده است.' : 'برای این درس تکلیف منتشرشده‌ای وجود ندارد.', 'muted'));
  }

  const rows = assignments.map((assignment) => {
    const actions = el('div', { className: 'row-actions' },
      el('a', { className: 'button secondary', href: `#/assignments/${assignment.id}`, text: 'مشاهده تکلیف' }));
    if (instructor && assignment.status === 'DRAFT') {
      const publishButton = el('button', { className: 'button', type: 'button', text: 'انتشار تکلیف' });
      publishButton.addEventListener('click', async () => {
        publishButton.disabled = true;
        try {
          await api.publishAssignment(assignment.id);
          refresh();
        } catch (error) {
          publishButton.disabled = false;
          actions.append(messageBox(error.message, 'error'));
        }
      });
      actions.append(publishButton);
    }
    return el('article', { className: 'list-row' },
      el('div', { className: 'list-main' },
        el('div', { className: 'card-head' },
          el('h3', { text: assignment.title }),
          el('span', { className: `badge ${assignment.status === 'PUBLISHED' ? 'badge-ok' : 'badge-draft'}`, text: assignmentStatusLabel(assignment.status) })),
        el('p', { className: 'muted', text: `مهلت: ${formatDateTime(assignment.dueAt)}` }),
        instructor
          ? el('p', { className: 'muted', text: `تعداد پاسخ‌ها: ${assignment.submissionCount}` })
          : (assignment.submitted ? el('span', { className: 'badge badge-enrolled', text: 'پاسخ ارسال شده' }) : null)),
      actions);
  });

  return el('section', { className: 'panel' }, el('h2', { text: 'تکالیف' }), ...rows);
}

export async function renderCourse(route, refresh) {
  const user = getCurrentUser();
  const course = await api.course(route.id);
  const instructor = isInstructor();
  const canSeeAnnouncements = instructor || course.enrolled;
  const [announcements, assignments] = await Promise.all([
    canSeeAnnouncements ? api.announcements(course.id) : Promise.resolve([]),
    api.assignments(course.id),
  ]);

  const page = el('section', { className: 'page' },
    el('div', { className: 'page-head' },
      el('div', {},
        el('p', { className: 'muted' }, el('a', { href: '#/courses', text: 'بازگشت به درس‌ها' })),
        el('h2', { text: course.title }),
        el('p', { className: 'muted', text: `کد درس: ${course.code} — استاد: ${course.instructorName}` })),
      el('span', { className: `badge ${course.status === 'PUBLISHED' ? 'badge-ok' : 'badge-draft'}`, text: courseStatusLabel(course.status) })));

  if (instructor && course.status === 'DRAFT') {
    const feedback = el('div');
    const publishButton = el('button', { className: 'button', type: 'button', text: 'انتشار درس' });
    publishButton.addEventListener('click', async () => {
      publishButton.disabled = true;
      try {
        await api.publishCourse(course.id);
        refresh();
      } catch (error) {
        publishButton.disabled = false;
        feedback.replaceChildren(messageBox(error.message, 'error'));
      }
    });
    page.append(el('div', { className: 'panel' },
      el('h3', { text: 'انتشار درس' }),
      el('p', { className: 'muted', text: 'تا زمانی که درس منتشر نشود، دانشجویان آن را نمی‌بینند.' }),
      publishButton, feedback));
  }

  const enroll = enrollPanel(course, refresh);
  if (enroll) {
    page.append(enroll);
  }

  if (canSeeAnnouncements) {
    page.append(announcementPanel(announcements));
  }

  page.append(assignmentList(course, assignments, refresh));

  if (instructor) {
    page.append(el('section', { className: 'panel' },
      assignmentForm(course.id, refresh),
      announcementForm(course.id, refresh)));
  }

  if (user.role === 'STUDENT' && !course.enrolled && course.status === 'PUBLISHED') {
    page.append(messageBox('تکالیف این درس پس از ثبت‌نام نمایش داده می‌شوند.', 'muted'));
  }

  return page;
}
