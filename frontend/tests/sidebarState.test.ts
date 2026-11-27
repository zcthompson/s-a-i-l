// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadExpandedSections, saveExpandedSections } from '../src/lib/sidebarState';

const key = 'sail.sidebar.expanded.v1';
const defaults = { customers: true, settings: false };
const knownIds = new Set(Object.keys(defaults));

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => { values.set(name, value); },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('sidebar expansion storage', () => {
  it('round-trips boolean preferences without mutating defaults', () => {
    const sections = { customers: false, settings: true };
    saveExpandedSections(sections);
    expect(localStorage.getItem(key)).toBe(JSON.stringify(sections));
    expect(loadExpandedSections(defaults, knownIds)).toEqual(sections);
    expect(defaults).toEqual({ customers: true, settings: false });
  });

  it('returns defaults when storage is empty', () => {
    expect(loadExpandedSections(defaults, knownIds)).toEqual(defaults);
  });

  it.each(['broken JSON', 'null', '[]', '42', '"string"'])('returns defaults for invalid data: %s', value => {
    localStorage.setItem(key, value);
    expect(loadExpandedSections(defaults, knownIds)).toEqual(defaults);
  });

  it('drops unknown stored ids and keeps missing defaults', () => {
    localStorage.setItem(key, JSON.stringify({ settings: true, unknown: true }));
    expect(loadExpandedSections(defaults, knownIds)).toEqual({ customers: true, settings: true });
  });

  it('falls back to defaults for non-boolean stored values', () => {
    localStorage.setItem(key, JSON.stringify({ customers: 0, settings: 'true' }));
    expect(loadExpandedSections(defaults, knownIds)).toEqual(defaults);
  });

  it('silently ignores failed writes', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('quota'); } });
    expect(() => saveExpandedSections(defaults)).not.toThrow();
  });

  it('uses defaults when reads throw', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(loadExpandedSections(defaults, knownIds)).toEqual(defaults);
  });

  it('supports missing browser storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadExpandedSections(defaults, knownIds)).toEqual(defaults);
    expect(() => saveExpandedSections(defaults)).not.toThrow();
  });
});
