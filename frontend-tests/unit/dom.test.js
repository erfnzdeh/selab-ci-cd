import { describe, expect, it, vi } from 'vitest';
import { el, formRow, messageBox } from '../../frontend/src/dom.js';

describe('el', () => {
  it('sets text, class and attributes, and skips empty values', () => {
    const link = el('a', { className: 'button', text: 'درس‌ها', href: '#/courses', title: null, hidden: false });

    expect(link.outerHTML).toBe('<a class="button" href="#/courses">درس‌ها</a>');
  });

  it('writes text as text, so an answer with HTML in it does not run', () => {
    const node = el('p', { text: '<img src=x onerror=alert(1)>' });

    expect(node.children).toHaveLength(0);
    expect(node.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('connects event handlers and appends only real children', () => {
    const onClick = vi.fn();
    const button = el('button', { onClick }, 'ثبت', null, false, [el('b', { text: '!' })]);
    button.click();

    expect(onClick).toHaveBeenCalledOnce();
    expect(button.childNodes).toHaveLength(2);
  });
});

describe('messageBox and formRow', () => {
  it('gives an error message its own class', () => {
    expect(messageBox('خطا', 'error').className).toBe('message message-error');
    expect(messageBox('پیام').className).toBe('message message-info');
  });

  it('puts the input inside its label', () => {
    const input = el('input', { type: 'text' });
    const row = formRow('عنوان', input);

    expect(row.tagName).toBe('LABEL');
    expect(row.control).toBe(input);
  });
});
