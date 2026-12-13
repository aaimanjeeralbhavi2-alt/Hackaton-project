export const THEME_STORAGE_KEY = 'safeyou_theme_v1';

export function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return 'dark';
}

export function saveTheme(theme) {
  try {
    if (theme === 'light' || theme === 'dark') {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {}
}

export function applyTheme(theme) {
  const valid = theme === 'light' ? 'light' : 'dark';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', valid);
    document.documentElement.classList.toggle('dark', valid === 'dark');
    document.documentElement.classList.toggle('light', valid === 'light');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', valid === 'light' ? '#F8FAFC' : '#070B19');
    }
  }
  return valid;
}
