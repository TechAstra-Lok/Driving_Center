import { api } from '../api.js';
import { formatDualDate } from '../calendar.js';
import { clear, el, safeImage } from '../dom.js';
import { getLang, onLangChange, pickLang, t } from '../i18n.js';
import { bootstrapPage } from '../layout.js';

let offers = [];
let showExpired = false;

async function load() {
  try {
    const res = await api.get(`/api/v1/offers${showExpired ? '?include_expired=1' : ''}`);
    offers = res?.data || [];
  } catch {
    offers = [];
  }
  render();
}

function render() {
  const host = document.getElementById('offers-list');
  clear(host);
  const lang = getLang();
  if (!offers.length) {
    host.appendChild(el('div', { className: 'empty-state', style: 'grid-column:1/-1;', text: t('no_offers') }));
    return;
  }

  for (const o of offers) {
    const statusText = o.is_expired ? (lang === 'ne' ? 'म्याद सकिएको' : 'Expired') : (o.is_upcoming ? (lang === 'ne' ? 'आगामी' : 'Upcoming') : (lang === 'ne' ? 'सक्रिय' : 'Active'));
    const bodyChildren = [
      el('div', { className: 'meta-inline' }, [
        el('span', { text: o.applicable_category }),
        el('span', { className: 'meta-sep', text: '·' }),
        el('span', { text: statusText }),
      ]),
      el('h2', { className: 'card-title', text: pickLang(o, 'title') }),
      el('p', { className: 'card-text', text: pickLang(o, 'description') }),
      el('p', { className: 'field-help tabular', text: `${t('valid_from')}: ${formatDualDate(o.valid_from_ad, lang)}` }),
      el('p', { className: 'field-help tabular', text: `${t('valid_until')}: ${formatDualDate(o.valid_until_ad, lang)}` }),
    ];
    if (pickLang(o, 'terms')) {
      bodyChildren.push(el('p', { className: 'field-help', text: pickLang(o, 'terms') }));
    }
    const priceWrap = el('div', { className: 'card-footer' });
    if (o.discounted_price !== null && o.discounted_price !== undefined) {
      const pNode = el('div', { className: 'tabular' });
      if (o.original_price !== null && o.original_price !== undefined) {
        pNode.appendChild(el('span', { style: 'text-decoration:line-through;color:var(--text-subtle);margin-right:0.5rem;', text: `${o.currency} ${Number(o.original_price).toLocaleString()}` }));
      }
      pNode.appendChild(el('strong', { text: `${o.currency} ${Number(o.discounted_price).toLocaleString()}` }));
      priceWrap.appendChild(pNode);
    } else {
      priceWrap.appendChild(el('span', { className: 'field-help', text: lang === 'ne' ? 'सोधपुछ गर्नुहोस्' : 'Contact for fee' }));
    }
    priceWrap.appendChild(el('a', { href: '/pages/contact.html#inquiry', className: 'btn btn-primary btn-sm', text: t('cta_enroll') }));
    bodyChildren.push(priceWrap);

    const cardChildren = [];
    if (o.image_url) {
      cardChildren.push(el('div', { className: 'card-media card-media-wide' }, [safeImage(o.image_url, pickLang(o, 'title'))]));
    }
    cardChildren.push(el('div', { className: 'card-body' }, bodyChildren));
    host.appendChild(el('article', { className: 'card' }, cardChildren));
  }
}

(async () => {
  await bootstrapPage('offers');
  await load();
  const cb = document.getElementById('offers-show-expired');
  cb.addEventListener('change', () => {
    showExpired = cb.checked;
    load();
  });
  onLangChange(render);
})();
