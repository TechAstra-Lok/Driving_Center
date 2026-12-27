// Shared Header, Utility Bar, Footer, and Reusable Student Inquiry Form.
// Hydrates official business information strictly from /api/v1/site/bootstrap (zero duplicate constants).

import { api } from './api.js';
import { adToBS, getNepalTimeString, getNepalTodayAD } from './calendar.js';
import { clear, el } from './dom.js';
import { applyI18nToDOM, getLang, initI18n, onLangChange, pickLang, setLang, t } from './i18n.js';
import { initPWA, onInstallAvailability, triggerInstall } from './pwa.js';
import { getTheme, initTheme, toggleTheme } from './theme.js';

export const FALLBACK_SETTINGS = {
  business_name_en: 'New Ilam Panchthar Motor Driving Center',
  business_name_ne: 'न्यू इलाम पाँचथर ड्राइभिङ सेन्टर',
  owner_name: 'Nanda Kumar Prasai',
  address_en: 'Birtamode-1, Ramchowk, North Devi Panchakanya Planning Road No. 3, West of Shiva Statue, Jhapa, Nepal.',
  address_ne: 'बिर्तामोड-१, रामचोक, उत्तर देवी पञ्चकन्या प्लानिङ रोड नं. ३, शिव मुर्ति पश्चिम, झापा, नेपाल।',
  trial_ground_en: 'Behind Balmiki Lincoln College (New Building).',
  trial_ground_ne: 'वाल्मिकी लिंकन कलेज (नयाँ भवन) पछाडि।',
  phone_primary: '9817964414',
  phone_secondary: '9842762568',
  email: 'ilampanchtardriving@gmail.com',
};

let siteState = {
  settings: FALLBACK_SETTINGS,
  nepal: null,
  postCategories: [],
};

export function getSiteState() {
  return siteState;
}

const NAV_ITEMS = [
  { href: '/', key: 'nav_home', id: 'home' },
  { href: '/pages/about.html', key: 'nav_about', id: 'about' },
  { href: '/pages/posts.html', key: 'nav_posts', id: 'posts' },
  { href: '/pages/offers.html', key: 'nav_offers', id: 'offers' },
  { href: '/pages/services.html', key: 'nav_services', id: 'services' },
  { href: '/simulator/', key: 'nav_simulator', id: 'simulator' },
  { href: '/pages/likhit.html', key: 'nav_likhit', id: 'likhit' },
  { href: '/pages/contact.html', key: 'nav_contact', id: 'contact' },
];

export async function bootstrapPage(activeNavId = 'home') {
  initTheme();
  let defaultLang = 'en';
  try {
    const res = await api.get('/api/v1/site/bootstrap');
    if (res?.data?.settings) {
      siteState.settings = res.data.settings;
      defaultLang = res.data.settings.default_language || 'en';
    }
    siteState.nepal = res?.data?.nepal || null;
    siteState.postCategories = res?.data?.post_categories || [];
  } catch {
    // Fallback defaults stay intact if offline
  }

  await initI18n(defaultLang);
  renderShell(activeNavId);
  initPWA();

  onLangChange(() => {
    renderShell(activeNavId);
    applyI18nToDOM();
  });

  // Update live Nepal clock every 15 seconds (Asia/Kathmandu)
  updateClock();
  setInterval(updateClock, 15000);
  return siteState;
}

function updateClock() {
  const node = document.getElementById('live-nepal-clock');
  if (!node) return;
  const lang = getLang();
  try {
    const todayAd = getNepalTodayAD();
    const bs = adToBS(todayAd);
    const timeStr = getNepalTimeString(lang);
    node.textContent = lang === 'ne'
      ? `नेपाली मिति: ${bs.formattedNe} · ${bs.weekdayNe} · ${timeStr} (Asia/Kathmandu)`
      : `${bs.formattedEn} · ${bs.ad} · ${timeStr} (Asia/Kathmandu)`;
  } catch {
    node.textContent = '';
  }
}

function renderShell(activeNavId) {
  const headerHost = document.getElementById('site-header');
  const utilityHost = document.getElementById('utility-bar');
  const footerHost = document.getElementById('site-footer');
  const lang = getLang();
  const s = siteState.settings;

  // Skip link
  if (!document.querySelector('.skip-link')) {
    document.body.prepend(el('a', { href: '#main-content', className: 'skip-link', text: t('skip_to_content') }));
  }

  if (headerHost) {
    headerHost.className = 'site-header';
    clear(headerHost);

    const navLinks = NAV_ITEMS.map((item) =>
      el('a', {
        href: item.href,
        text: t(item.key),
        'aria-current': item.id === activeNavId ? 'page' : null,
      })
    );

    const langSwitch = el('div', { className: 'lang-switch', role: 'group', 'aria-label': 'Language switcher' }, [
      el('button', {
        type: 'button',
        text: 'EN',
        'aria-pressed': lang === 'en' ? 'true' : 'false',
        onClick: () => setLang('en'),
      }),
      el('button', {
        type: 'button',
        text: 'नेपाली',
        'aria-pressed': lang === 'ne' ? 'true' : 'false',
        onClick: () => setLang('ne'),
      }),
    ]);

    const menuBtn = el('button', {
      type: 'button',
      className: 'mobile-menu-btn',
      'aria-label': 'Open menu',
      onClick: () => openDrawer(activeNavId),
    }, [
      el('span', { 'aria-hidden': 'true', text: '☰' }),
    ]);

    headerHost.appendChild(
      el('div', { className: 'container header-inner' }, [
        el('a', { href: '/', className: 'brand-link' }, [
          el('img', { src: '/icons/icon.svg', alt: '' }),
          el('span', { text: t('brand_short') }),
        ]),
        el('nav', { className: 'primary-nav', 'aria-label': 'Primary' }, navLinks),
        el('div', { className: 'header-actions' }, [
          langSwitch,
          el('a', { href: '/pages/contact.html#inquiry', className: 'btn btn-primary btn-sm header-cta', text: t('cta_enroll') }),
          menuBtn,
        ]),
      ])
    );
  }

  if (utilityHost) {
    utilityHost.className = 'utility-bar';
    clear(utilityHost);
    const installBtn = el('button', {
      type: 'button',
      className: 'utility-link-btn',
      style: 'display:none;',
      text: t('cta_install'),
      onClick: () => triggerInstall(),
    });
    onInstallAvailability((avail) => {
      installBtn.style.display = avail ? 'inline-block' : 'none';
    });

    const themeBtn = el('button', {
      type: 'button',
      className: 'utility-link-btn',
      text: getTheme() === 'dark' ? t('theme_light') : t('theme_dark'),
      onClick: () => {
        const next = toggleTheme();
        themeBtn.textContent = next === 'dark' ? t('theme_light') : t('theme_dark');
      },
    });

    utilityHost.appendChild(
      el('div', { className: 'container utility-bar-inner' }, [
        el('span', { id: 'live-nepal-clock', className: 'tabular' }),
        el('div', { className: 'utility-tools' }, [
          installBtn,
          themeBtn,
          el('a', { href: '/pages/admin.html', className: 'utility-link-btn', text: t('nav_admin') }),
        ]),
      ])
    );
    utilityHost.appendChild(el('div', { className: 'dhaka-strip', 'aria-hidden': 'true' }));
    updateClock();
  }

  if (footerHost) {
    footerHost.className = 'site-footer';
    clear(footerHost);
    const yearAd = new Date().getFullYear();
    footerHost.appendChild(
      el('div', { className: 'container' }, [
        el('div', { className: 'footer-grid' }, [
          el('div', {}, [
            el('div', { className: 'footer-title', text: pickLang(s, 'business_name') }),
            el('p', { style: 'font-size:0.9rem;color:#b4becb;margin:0 0 0.75rem;', text: pickLang(s, 'address') }),
            el('p', { style: 'font-size:0.85rem;color:#9aa5b4;margin:0;', text: `${t('trial_ground_label')}: ${pickLang(s, 'trial_ground')}` }),
          ]),
          el('div', {}, [
            el('div', { className: 'footer-title', text: t('footer_nav') }),
            el('ul', { className: 'footer-links' }, NAV_ITEMS.slice(0, 5).map((i) => el('li', {}, [el('a', { href: i.href, text: t(i.key) })]))),
          ]),
          el('div', {}, [
            el('div', { className: 'footer-title', text: t('footer_training') }),
            el('ul', { className: 'footer-links' }, [
              el('li', {}, [el('a', { href: '/pages/services.html#B', text: 'CATEGORY B' })]),
              el('li', {}, [el('a', { href: '/pages/services.html#AK', text: 'CATEGORY A/K' })]),
              el('li', {}, [el('a', { href: '/pages/services.html#G', text: 'CATEGORY G' })]),
              el('li', {}, [el('a', { href: '/pages/services.html#F', text: 'CATEGORY F' })]),
              el('li', {}, [el('a', { href: '/simulator/', text: t('nav_simulator') })]),
              el('li', {}, [el('a', { href: '/pages/likhit.html', text: t('nav_likhit') })]),
            ]),
          ]),
          el('div', {}, [
            el('div', { className: 'footer-title', text: t('footer_contact') }),
            el('ul', { className: 'footer-links tabular' }, [
              el('li', {}, [el('a', { href: `tel:${s.phone_primary}`, text: s.phone_primary })]),
              el('li', {}, [el('a', { href: `tel:${s.phone_secondary}`, text: s.phone_secondary })]),
              el('li', {}, [el('a', { href: `mailto:${s.email}`, text: s.email })]),
              el('li', {}, [el('a', { href: '/pages/admin.html', text: t('footer_admin_link') })]),
            ]),
          ]),
        ]),
        el('div', { className: 'footer-bottom' }, [
          el('span', { text: `© ${yearAd} ${pickLang(s, 'business_name')}. ${t('footer_rights')}` }),
          el('span', { text: `${t('about_owner_label')}: ${s.owner_name} · Asia/Kathmandu (UTC+05:45)` }),
        ]),
      ])
    );
  }
}

function openDrawer(activeNavId) {
  let drawer = document.getElementById('mobile-nav-drawer');
  if (drawer) drawer.remove();
  const close = () => drawer.classList.remove('open');

  const installBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary btn-sm',
    text: t('cta_install'),
    style: 'display:none;',
    onClick: () => { close(); triggerInstall(); },
  });
  onInstallAvailability((avail) => { installBtn.style.display = avail ? 'inline-flex' : 'none'; });

  drawer = el('div', { id: 'mobile-nav-drawer', className: 'mobile-drawer open', role: 'dialog', 'aria-modal': 'true' }, [
    el('div', { className: 'mobile-drawer-panel' }, [
      el('div', { className: 'mobile-drawer-head' }, [
        el('strong', { text: t('brand_short') }),
        el('button', { type: 'button', className: 'icon-btn', 'aria-label': t('close'), onClick: close, text: '✕' }),
      ]),
      el('nav', { 'aria-label': 'Mobile navigation' }, NAV_ITEMS.map((item) =>
        el('a', {
          href: item.href,
          text: t(item.key),
          'aria-current': item.id === activeNavId ? 'page' : null,
        })
      )),
      el('div', { className: 'mobile-drawer-footer' }, [
        el('a', { href: '/pages/contact.html#inquiry', className: 'btn btn-primary', text: t('cta_enroll') }),
        installBtn,
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          text: getTheme() === 'dark' ? t('theme_light') : t('theme_dark'),
          onClick: () => { toggleTheme(); close(); },
        }),
      ]),
    ]),
  ]);
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) close();
  });
  document.body.appendChild(drawer);
}

export function renderInquiryForm(host, presetCategory = '', presetVehicle = '') {
  if (!host) return;
  clear(host);
  const statusBox = el('div', { role: 'status', 'aria-live': 'polite' });
  const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: t('cta_send_inquiry') });

  const form = el('form', { className: 'form-grid', novalidate: false }, [
    el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'inq-name', text: t('label_full_name') }),
        el('input', { id: 'inq-name', name: 'full_name', type: 'text', required: true, minlength: 2, maxlength: 120, placeholder: t('ph_full_name') }),
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'inq-mobile', text: t('label_mobile') }),
        el('input', { id: 'inq-mobile', name: 'mobile', type: 'tel', required: true, maxlength: 20, placeholder: t('ph_mobile') }),
      ]),
    ]),
    el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'inq-email', text: t('label_email') }),
        el('input', { id: 'inq-email', name: 'email', type: 'email', maxlength: 254, placeholder: t('ph_email') }),
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'inq-lang', text: t('label_pref_lang') }),
        el('select', { id: 'inq-lang', name: 'preferred_language' }, [
          el('option', { value: 'ne', text: 'नेपाली (Nepali)', selected: getLang() === 'ne' }),
          el('option', { value: 'en', text: 'English', selected: getLang() === 'en' }),
        ]),
      ]),
    ]),
    el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'inq-cat', text: t('label_category') }),
        el('select', { id: 'inq-cat', name: 'category_code' }, [
          el('option', { value: 'B', text: 'CATEGORY B — Car, Jeep, Delivery Van, Scorpio', selected: presetCategory === 'B' }),
          el('option', { value: 'A/K', text: 'CATEGORY A/K — Bike, Motorcycle, Scooty', selected: presetCategory === 'A/K' }),
          el('option', { value: 'G', text: 'CATEGORY G — Bus, Truck, Lorry', selected: presetCategory === 'G' }),
          el('option', { value: 'F', text: 'CATEGORY F — Mini Bus, Hiace, EV Micro', selected: presetCategory === 'F' }),
        ]),
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'inq-veh', text: t('label_vehicle') }),
        el('input', { id: 'inq-veh', name: 'vehicle_type', type: 'text', maxlength: 80, value: presetVehicle, placeholder: t('ph_vehicle') }),
      ]),
    ]),
    el('div', { className: 'field' }, [
      el('label', { for: 'inq-msg', text: t('label_message') }),
      el('textarea', { id: 'inq-msg', name: 'message', maxlength: 2000, placeholder: t('ph_message') }),
    ]),
    statusBox,
    el('div', { className: 'flex-row' }, [submitBtn]),
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clear(statusBox);
    submitBtn.disabled = true;
    const fd = new FormData(form);
    const payload = {
      full_name: String(fd.get('full_name') || '').trim(),
      mobile: String(fd.get('mobile') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      preferred_language: String(fd.get('preferred_language') || getLang()),
      category_code: String(fd.get('category_code') || ''),
      vehicle_type: String(fd.get('vehicle_type') || '').trim(),
      message: String(fd.get('message') || '').trim(),
    };
    try {
      const res = await api.post('/api/v1/inquiries', payload);
      const bsText = getLang() === 'ne' ? res.data.submitted_bs_ne : `${res.data.submitted_bs_en} (${res.data.submitted_date_ad})`;
      statusBox.appendChild(el('div', { className: 'alert alert-success', text: `${t('inq_success')} ${bsText}` }));
      form.reset();
    } catch (err) {
      statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message || t('inq_error') }));
    } finally {
      submitBtn.disabled = false;
    }
  });

  host.appendChild(form);
}
