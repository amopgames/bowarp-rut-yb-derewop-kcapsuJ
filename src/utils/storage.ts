import { DEFAULT_PACK_OPTIONS, type SavedLinkEntry } from '../shared/smartPack';

const STORAGE_KEY = 'smart_pack_saved_links_v1';
const MAX_SAVED_LINKS = 40;

export function loadSavedLinks(): SavedLinkEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedLinkEntry =>
          item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.projectId === 'string' &&
          typeof item.apiUrl === 'string' &&
          typeof item.savedAt === 'string'
      )
      .map((item) => ({
        id: item.id,
        projectId: item.projectId,
        projectTitle: typeof item.projectTitle === 'string' ? item.projectTitle : `Project ${item.projectId}`,
        author: typeof item.author === 'string' ? item.author : 'Scratch creator',
        apiUrl: item.apiUrl,
        urlStyle: item.urlStyle === 'query' ? 'query' : 'path',
        options: { ...DEFAULT_PACK_OPTIONS, ...(item.options || {}) },
        savedAt: item.savedAt,
      }));
  } catch {
    return [];
  }
}

export function saveLinksToStorage(entries: SavedLinkEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_SAVED_LINKS)));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}
