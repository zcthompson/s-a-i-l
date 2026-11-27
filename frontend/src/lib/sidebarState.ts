const STORAGE_KEY = 'sail.sidebar.expanded.v1';

/** Restore reviewed boolean section preferences; storage is optional. */
export function loadExpandedSections(
  defaults: Record<string, boolean>,
  knownIds: ReadonlySet<string>,
): Record<string, boolean> {
  const sections = { ...defaults };
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return sections;
    for (const id of knownIds) {
      if (Object.prototype.hasOwnProperty.call(stored, id)) {
        const value = (stored as Record<string, unknown>)[id];
        if (typeof value === 'boolean') sections[id] = value;
      }
    }
  } catch {
    // Unavailable storage and malformed preferences both use defaults.
  }
  return sections;
}

/** Persist preferences without making storage availability a UI requirement. */
export function saveExpandedSections(sections: Record<string, boolean>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sections));
  } catch {
    // Private browsing, quota limits, and missing storage are harmless.
  }
}
