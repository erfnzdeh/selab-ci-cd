import { describe, expect, it } from 'vitest';
import { courseStatusLabel, formatDateTime, gradeLabel, roleLabel, versionLabel } from '../../frontend/src/format.js';

describe('gradeLabel', () => {
  it('shows zero as a grade, not as "not graded"', () => {
    expect(gradeLabel(0, null)).toBe('0');
  });

  it('adds the letter when there is one', () => {
    expect(gradeLabel(18, 'الف')).toBe('18 (الف)');
  });

  it('says so when there is no grade yet', () => {
    expect(gradeLabel(null, null)).toBe('نمره‌داده‌نشده');
    expect(gradeLabel(undefined)).toBe('نمره‌داده‌نشده');
  });
});

describe('formatDateTime', () => {
  it('pads every part to two digits', () => {
    expect(formatDateTime(new Date(2026, 0, 5, 7, 3).toISOString())).toBe('2026-01-05 07:03');
  });

  it('gives the same placeholder for a missing and an invalid date', () => {
    expect(formatDateTime('not a date')).toBe(formatDateTime(null));
  });
});

it('shortens a commit SHA and leaves other version names alone', () => {
  expect(versionLabel('a1b2c3d4e5f60718293a4b5c6d7e8f9012345678')).toBe('a1b2c3d');
  expect(versionLabel('dev')).toBe('dev');
});

it('translates statuses and roles', () => {
  expect(courseStatusLabel('PUBLISHED')).toBe('منتشرشده');
  expect(courseStatusLabel('DRAFT')).toBe('پیش‌نویس');
  expect(roleLabel('INSTRUCTOR')).toBe('استاد');
});
