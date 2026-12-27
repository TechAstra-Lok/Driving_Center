import { api } from '../api.js';
import { clear, el, safeImage } from '../dom.js';
import { onLangChange, pickLang, t } from '../i18n.js';
import { bootstrapPage, getSiteState } from '../layout.js';

let categories = [];

function render() {
  const { settings } = getSiteState();
  document.getElementById('about-intro').textContent = pickLang(settings, 'about_intro');
  document.getElementById('about-mission').textContent = pickLang(settings, 'mission');
  document.getElementById('about-vision').textContent = pickLang(settings, 'vision');
  document.getElementById('about-philosophy').textContent = pickLang(settings, 'philosophy');

  const details = document.getElementById('about-details');
  clear(details);
  details.appendChild(
    el('div', { className: 'grid-2' }, [
      el('div', {}, [
        el('div', { className: 'fact-label', text: t('about_owner_label') }),
        el('div', { className: 'fact-value', text: settings.owner_name }),
      ]),
      el('div', {}, [
        el('div', { className: 'fact-label', text: t('fact_phone') }),
        el('div', { className: 'fact-value tabular', text: `${settings.phone_primary} · ${settings.phone_secondary}` }),
      ]),
      el('div', {}, [
        el('div', { className: 'fact-label', text: t('office_address') }),
        el('div', { className: 'fact-value', text: pickLang(settings, 'address') }),
      ]),
      el('div', {}, [
        el('div', { className: 'fact-label', text: t('trial_ground_label') }),
        el('div', { className: 'fact-value', text: pickLang(settings, 'trial_ground') }),
      ]),
    ])
  );

  const catHost = document.getElementById('about-categories');
  clear(catHost);
  for (const cat of categories) {
    catHost.appendChild(
      el('article', { className: 'card' }, [
        el('div', { className: 'card-media' }, [safeImage(cat.image_url, pickLang(cat, 'name'))]),
        el('div', { className: 'card-body' }, [
          el('h3', { className: 'card-title', text: pickLang(cat, 'name') }),
          el('p', { className: 'card-text', text: (cat.vehicles || []).map((v) => pickLang(v, 'name')).join(' · ') }),
        ]),
      ])
    );
  }
}

(async () => {
  await bootstrapPage('about');
  try {
    const res = await api.get('/api/v1/services');
    categories = res?.data || [];
  } catch { /* fallback empty */ }
  render();
  onLangChange(render);
})();
