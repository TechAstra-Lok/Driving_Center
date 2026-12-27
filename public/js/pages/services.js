import { api } from '../api.js';
import { clear, el, safeImage } from '../dom.js';
import { onLangChange, pickLang, t } from '../i18n.js';
import { bootstrapPage } from '../layout.js';

let categories = [];

function vehiclePhotoFor(v) {
  const n = String(v?.name_en || '').toLowerCase();
  if (n.includes('scoot')) return '/src/assets/images/photo_cat_k_scooter_1798380264271.jpg';
  if (n.includes('shine') || n.includes('motorcycle') || n.includes('bike')) return '/src/assets/images/photo_cat_a_honda_shine_1798380264039.jpg';
  if (n.includes('alto')) return '/src/assets/images/photo_cat_b_alto800_1798380262009.jpg';
  if (n.includes('hiace')) return '/src/assets/images/photo_cat_f_hiace_1798380266989.jpg';
  if (n.includes('bus') && !n.includes('micro')) return '/src/assets/images/photo_cat_g_bus_1798380267054.jpg';
  return '';
}

function render() {
  const host = document.getElementById('services-container');
  clear(host);
  for (const cat of categories) {
    const anchor = cat.code.replace(/[^a-zA-Z0-9]/g, '');
    const section = el('section', { id: anchor, style: 'margin-bottom:3.25rem;' }, [
      el('div', { className: 'hero-grid', style: 'align-items:center;margin-bottom:1.5rem;' }, [
        el('div', {}, [
          el('h2', { className: 'section-title', text: pickLang(cat, 'name') }),
          el('p', { className: 'section-subtitle', text: pickLang(cat, 'description') }),
          el('div', { className: 'mt-2 flex-row' }, [
            el('a', {
              href: `/pages/contact.html?category=${encodeURIComponent(cat.code)}#inquiry`,
              className: 'btn btn-primary btn-sm',
              text: t('inquire_category'),
            }),
            el('a', { href: '/simulator/', className: 'btn btn-ghost btn-sm', text: t('sim_open') }),
          ]),
        ]),
        el('div', { style: 'border-radius:12px;overflow:hidden;border:1px solid var(--border);aspect-ratio:16/9;' }, [
          safeImage(cat.image_url, pickLang(cat, 'name')),
        ]),
      ]),
      el('div', { className: 'grid-4' }, (cat.vehicles || []).map((v) => {
        const photo = vehiclePhotoFor(v);
        return el('article', { className: 'card' }, [
          photo ? el('div', { className: 'card-media', style: 'aspect-ratio:16/10;' }, [safeImage(photo, pickLang(v, 'name'))]) : null,
          el('div', { className: 'card-body' }, [
            el('h3', { className: 'card-title', text: pickLang(v, 'name') }),
            el('p', { className: 'card-text', text: pickLang(v, 'description') }),
            el('p', { className: 'field-help mt-1', text: pickLang(v, 'training_info') }),
            el('div', { className: 'card-footer' }, [
              el('a', {
                href: `/pages/contact.html?category=${encodeURIComponent(cat.code)}&vehicle=${encodeURIComponent(v.name_en)}#inquiry`,
                className: 'utility-link-btn',
                style: 'padding:0;font-weight:600;color:var(--accent);',
                text: t('cta_enroll'),
              }),
            ]),
          ]),
        ]);
      })),
    ]);
    host.appendChild(section);
  }
}

(async () => {
  await bootstrapPage('services');
  try {
    const res = await api.get('/api/v1/services');
    categories = res?.data || [];
  } catch { /* fallback empty */ }
  render();
  onLangChange(render);
})();
