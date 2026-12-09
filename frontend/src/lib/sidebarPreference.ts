/** Desktop collapse choice of the club sidebar (INC-63), remembered between visits. */
/** Key under which the desktop collapse choice is remembered. */
export const SIDEBAR_COLLAPSED_KEY = 'clubconnect_sidebar_collapsed'

export function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

export function storeSidebarCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed))
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit only.
  }
}
