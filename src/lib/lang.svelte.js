// Language toggle store using Svelte 5 runes + localStorage persistence

const KEY = 'plant-app-lang';

function detect() {
  if (typeof localStorage === 'undefined') return 'fr';
  const saved = localStorage.getItem(KEY);
  if (saved === 'fr' || saved === 'en') return saved;
  const nav = navigator.language?.toLowerCase() || 'fr';
  return nav.startsWith('en') ? 'en' : 'fr';
}

export const lang = $state({ value: 'fr' });

export function initLang() {
  lang.value = detect();
}

export function setLang(v) {
  lang.value = v;
  if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, v);
}

export function t(fr, en) {
  return lang.value === 'en' ? en : fr;
}
