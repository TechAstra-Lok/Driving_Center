// PWA Service Worker registration, update toast, install prompt, and offline status.
import { el } from './dom.js';
import { t } from './i18n.js';

let deferredPrompt = null;
let installCallbacks = new Set();

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIOS() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent || '');
}

export function canInstall() {
  return !isStandalone() && (Boolean(deferredPrompt) || isIOS());
}

export function onInstallAvailability(cb) {
  installCallbacks.add(cb);
  cb(canInstall());
  return () => installCallbacks.delete(cb);
}

export async function triggerInstall() {
  if (deferredPrompt) {
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    for (const cb of installCallbacks) cb(canInstall());
    return outcome === 'accepted';
  }
  if (isIOS()) {
    showIOSGuide();
    return false;
  }
  return false;
}

function showIOSGuide() {
  let modal = document.getElementById('ios-install-modal');
  if (modal) {
    modal.classList.add('open');
    return;
  }
  modal = el('div', { id: 'ios-install-modal', className: 'modal-backdrop open', role: 'dialog', 'aria-modal': 'true' }, [
    el('div', { className: 'modal-dialog', style: 'max-width:400px;' }, [
      el('div', { className: 'modal-head' }, [
        el('h2', { className: 'card-title', text: t('ios_install_title') }),
      ]),
      el('p', { className: 'text-muted', text: t('ios_install_body') }),
      el('div', { className: 'mt-2' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: t('close'),
          onClick: () => modal.classList.remove('open'),
        }),
      ]),
    ]),
  ]);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });
  document.body.appendChild(modal);
}

function renderOfflineBanner() {
  const existing = document.getElementById('pwa-offline-toast');
  if (navigator.onLine) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;
  const toast = el('div', { id: 'pwa-offline-toast', className: 'status-toast', role: 'status', 'aria-live': 'polite' }, [
    el('span', { text: t('offline_notice') }),
  ]);
  document.body.appendChild(toast);
}

function renderUpdateToast(reg) {
  if (document.getElementById('pwa-update-toast')) return;
  const toast = el('div', { id: 'pwa-update-toast', className: 'status-toast', role: 'status' }, [
    el('span', { text: 'New version available.' }),
    el('button', {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      text: 'Update',
      onClick: () => {
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        window.location.reload();
      },
    }),
  ]);
  document.body.appendChild(toast);
}

export function initPWA() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    for (const cb of installCallbacks) cb(canInstall());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    for (const cb of installCallbacks) cb(false);
  });
  window.addEventListener('online', renderOfflineBanner);
  window.addEventListener('offline', renderOfflineBanner);
  renderOfflineBanner();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              renderUpdateToast(reg);
            }
          });
        });
      }).catch(() => {
        // SW unavailable (e.g., restricted context) — graceful degradation
      });
    });
  }
}
