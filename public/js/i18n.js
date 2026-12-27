// Centralized Bilingual (English & Nepali) Translation System

import { api } from './api.js';

const STORAGE_KEY = 'nip_lang';
const listeners = new Set();
let currentLang = 'en';
let dictionaries = { en: {}, ne: {} };
let loaded = false;

export function getLang() {
  return currentLang;
}

export async function initI18n(defaultLang = 'en') {
  const saved = (() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  })();
  currentLang = (saved === 'en' || saved === 'ne') ? saved : (defaultLang === 'ne' ? 'ne' : 'en');
  document.documentElement.lang = currentLang;

  if (!loaded) {
    try {
      const [enRes, neRes] = await Promise.all([
        fetch('/locales/en.json'),
        fetch('/locales/ne.json'),
      ]);
      dictionaries.en = enRes.ok ? await enRes.json() : {};
      dictionaries.ne = neRes.ok ? await neRes.json() : {};
    } catch {
      // keep empty fallback
    }
    // Merge optional admin-managed translation overrides from Python backend
    try {
      const overrides = await api.get('/api/v1/translations');
      if (Array.isArray(overrides?.data)) {
        for (const row of overrides.data) {
          if (row.key) {
            if (row.value_en) dictionaries.en[row.key] = row.value_en;
            if (row.value_ne) dictionaries.ne[row.key] = row.value_ne;
          }
        }
      }
    } catch {
      // offline or backend starting — static dictionaries remain active
    }
    loaded = true;
  }

  applyI18nToDOM();
  return currentLang;
}

export function setLang(lang) {
  if (lang !== 'en' && lang !== 'ne') return;
  if (currentLang === lang) return;
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = lang;
  applyI18nToDOM();
  for (const cb of listeners) {
    try { cb(lang); } catch { /* ignore subscriber error */ }
  }
}

export function onLangChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function t(key, fallback = '') {
  return dictionaries[currentLang]?.[key]
    || dictionaries.en?.[key]
    || dictionaries.ne?.[key]
    || fallback
    || key;
}

export function pickLang(obj, baseField, fallback = '') {
  if (!obj) return fallback;
  const primary = obj[`${baseField}_${currentLang}`];
  if (primary && String(primary).trim()) return String(primary);
  const alt = obj[`${baseField}_${currentLang === 'en' ? 'ne' : 'en'}`];
  if (alt && String(alt).trim()) return String(alt);
  return fallback;
}

export function applyI18nToDOM(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (key) node.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    const key = node.getAttribute('data-i18n-placeholder');
    if (key) node.setAttribute('placeholder', t(key));
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((node) => {
    const key = node.getAttribute('data-i18n-aria');
    if (key) node.setAttribute('aria-label', t(key));
  });
}
