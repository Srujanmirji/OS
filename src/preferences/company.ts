export const COMPANY_STORAGE_KEY = 'srujan.plaza.visitors.v1';

/** Visitors see each other unless one chose otherwise. A browser that blocks storage counts as no choice. */
export function readsCompany() {
  try {
    return localStorage.getItem(COMPANY_STORAGE_KEY) !== 'alone';
  } catch {
    return true;
  }
}

export function saveCompany(isShared: boolean) {
  try {
    localStorage.setItem(COMPANY_STORAGE_KEY, isShared ? 'shared' : 'alone');
  } catch {
    // The choice still holds for this visit.
  }
}
