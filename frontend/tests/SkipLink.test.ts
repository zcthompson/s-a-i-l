import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '..');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const theme = readFileSync(resolve(root, 'src/styles/theme.css'), 'utf8');

/** Last matching declaration wins (equal specificity) — jsdom lacks :focus in getComputedStyle. */
function cascadedLeft(el: Element): string | undefined {
  let left: string | undefined;
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules) as CSSStyleRule[]) {
      if (rule.selectorText && el.matches(rule.selectorText) && rule.style.left) left = rule.style.left;
    }
  }
  return left;
}

afterEach(() => { document.head.innerHTML = ''; document.body.innerHTML = ''; });

function mountSkipLink() {
  const style = document.createElement('style');
  // The skip-link rules only (jsdom cannot parse every rule in theme.css).
  const rules = theme.match(/a\[data-ui='skip-link'\][^{]*\{[^}]*\}/g) ?? [];
  style.textContent = rules.join('\n');
  document.head.appendChild(style);
  const link = html.match(/<a href="#main-content"[^>]*>[^<]*<\/a>/)![0];
  document.body.innerHTML = `${link}<main id="main-content" tabindex="-1"></main>`;
  return document.querySelector<HTMLAnchorElement>('a[data-ui="skip-link"]')!;
}

describe('Skip link (UX-40)', () => {
  it('has no inline off-screen style and targets the main landmark', () => {
    const link = mountSkipLink();
    expect(link.getAttribute('style')).toBeNull();
    expect(link.getAttribute('href')).toBe('#main-content');
  });

  it('stays off-screen until focused, then moves on-screen with tokenized colors', () => {
    expect(theme).toMatch(/a\[data-ui='skip-link'\]:focus[^{]*\{[^}]*left: var\(--space-2\)/);
    expect(html).toMatch(/a\[data-ui='skip-link'\]:not\(:focus\) \{ position: absolute; left: -9999px; \}/);
    const link = mountSkipLink();
    expect(cascadedLeft(link)).toBe('-9999px');
    link.focus();
    expect(document.activeElement).toBe(link);
    expect(link.matches(':focus')).toBe(true);
    expect(cascadedLeft(link)).toBe('var(--space-2)');
    link.blur();
    expect(cascadedLeft(link)).toBe('-9999px');
    expect(theme).toMatch(/a\[data-ui='skip-link'\] \{[^}]*background: var\(--ink\); color: var\(--neutral-0\)/);
  });
});
