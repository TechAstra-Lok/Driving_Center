import { api } from '../api.js';
import { formatDualDate } from '../calendar.js';
import { clear, el, safeImage } from '../dom.js';
import { getLang, onLangChange, pickLang, t } from '../i18n.js';
import { bootstrapPage, getSiteState, renderInquiryForm } from '../layout.js';

let cachedServices = [];
let cachedFeatured = [];
let cachedPosts = [];
let cachedOffers = [];

function renderAll() {
  const { settings } = getSiteState();
  const h1 = document.getElementById('hero-headline');
  const sub = document.getElementById('hero-subtitle');
  if (h1 && settings.hero_headline_en) h1.textContent = pickLang(settings, 'hero_headline', t('hero_headline'));
  if (sub && settings.hero_subtitle_en) sub.textContent = pickLang(settings, 'hero_subtitle', t('hero_subtitle'));

  const fOwner = document.getElementById('fact-owner');
  const fTrial = document.getElementById('fact-trial');
  const fPhones = document.getElementById('fact-phones');
  if (fOwner) fOwner.textContent = settings.owner_name;
  if (fTrial) fTrial.textContent = pickLang(settings, 'trial_ground');
  if (fPhones) fPhones.textContent = `${settings.phone_primary} · ${settings.phone_secondary}`;

  renderFeaturedPosts();
  renderCategories();
  renderPosts();
  renderOffers();
  renderContactSummary();
  renderInquiryForm(document.getElementById('home-inquiry-form'));
}

function renderFeaturedPosts() {
  const section = document.getElementById('featured-posts-section');
  const host = document.getElementById('home-featured-posts');
  if (!host || !section) return;
  clear(host);

  const { settings } = getSiteState();
  const limit = Math.max(1, Math.min(6, Number(settings.featured_posts_limit) || 4));
  const items = cachedFeatured.slice(0, limit);

  section.style.display = '';
  if (!items.length) {
    host.className = 'featured-grid';
    host.appendChild(
      el('div', { className: 'empty-state', style: 'grid-column:1/-1;' }, [
        el('p', { style: 'margin:0 0 0.75rem;', text: t('no_featured_posts') }),
        el('a', { href: '/pages/posts.html', className: 'btn btn-secondary btn-sm', text: t('cta_view_all') }),
      ])
    );
    return;
  }

  host.className = items.length >= 2 ? 'featured-grid has-lead' : 'featured-grid';
  const lang = getLang();

  items.forEach((p, idx) => {
    const isLead = idx === 0 && items.length >= 2;
    host.appendChild(
      el('article', { className: `card card-interactive featured-card${isLead ? ' featured-lead' : ''}` }, [
        el('div', { className: 'card-media card-media-wide featured-media' }, [
          safeImage(p.featured_image, pickLang(p, 'title')),
        ]),
        el('div', { className: 'card-body' }, [
          el('div', { className: 'meta-inline' }, [
            el('span', { className: 'featured-tag', text: t('featured_badge') }),
            el('span', { className: 'meta-sep', 'aria-hidden': 'true', text: '·' }),
            el('span', { text: lang === 'ne' ? p.category_name_ne : p.category_name_en }),
            el('span', { className: 'meta-sep', 'aria-hidden': 'true', text: '·' }),
            el('span', { className: 'tabular', text: formatDualDate(p.published_date_ad, lang) }),
          ]),
          el('h3', { className: `card-title${isLead ? ' featured-title' : ''}`, text: pickLang(p, 'title') }),
          el('p', { className: 'card-text', text: pickLang(p, 'summary') || pickLang(p, 'content').slice(0, isLead ? 190 : 120) }),
          el('div', { className: 'card-footer' }, [
            el('a', {
              href: `/pages/posts.html?slug=${encodeURIComponent(p.slug)}`,
              className: 'utility-link-btn',
              style: 'padding:0;font-weight:700;color:var(--accent);',
              text: t('read_more'),
            }),
          ]),
        ]),
      ])
    );
  });
}

function renderCategories() {
  const host = document.getElementById('home-categories');
  if (!host) return;
  clear(host);
  for (const cat of cachedServices) {
    const vehicleNames = (cat.vehicles || []).map((v) => pickLang(v, 'name')).join(' · ');
    const anchor = cat.code.replace(/[^a-zA-Z0-9]/g, '');
    host.appendChild(
      el('article', { className: 'card card-interactive' }, [
        el('div', { className: 'card-media' }, [
          safeImage(cat.image_url, pickLang(cat, 'name')),
        ]),
        el('div', { className: 'card-body' }, [
          el('h3', { className: 'card-title', text: pickLang(cat, 'name') }),
          el('p', { className: 'card-text', text: vehicleNames }),
          el('div', { className: 'card-footer' }, [
            el('a', { href: `/pages/services.html#${anchor}`, className: 'utility-link-btn', style: 'padding:0;font-weight:600;color:var(--accent);', text: t('cta_services') }),
          ]),
        ]),
      ])
    );
  }
}

function renderPosts() {
  const host = document.getElementById('home-posts');
  if (!host) return;
  clear(host);
  if (!cachedPosts.length) {
    host.appendChild(el('div', { className: 'empty-state', style: 'grid-column:1/-1;', text: t('no_posts') }));
    return;
  }
  const lang = getLang();
  for (const p of cachedPosts) {
    host.appendChild(
      el('article', { className: 'card card-interactive' }, [
        el('div', { className: 'card-media card-media-wide' }, [
          safeImage(p.featured_image, pickLang(p, 'title')),
        ]),
        el('div', { className: 'card-body' }, [
          el('div', { className: 'meta-inline' }, [
            p.is_featured ? el('span', { className: 'featured-tag', text: t('featured_badge') }) : null,
            p.is_featured ? el('span', { className: 'meta-sep', 'aria-hidden': 'true', text: '·' }) : null,
            el('span', { text: lang === 'ne' ? p.category_name_ne : p.category_name_en }),
            el('span', { className: 'meta-sep', 'aria-hidden': 'true', text: '·' }),
            el('span', { className: 'tabular', text: formatDualDate(p.published_date_ad, lang) }),
          ]),
          el('h3', { className: 'card-title', text: pickLang(p, 'title') }),
          el('p', { className: 'card-text', text: pickLang(p, 'summary') || pickLang(p, 'content').slice(0, 130) }),
          el('div', { className: 'card-footer' }, [
            el('a', { href: `/pages/posts.html?slug=${encodeURIComponent(p.slug)}`, className: 'utility-link-btn', style: 'padding:0;font-weight:600;color:var(--accent);', text: t('read_more') }),
          ]),
        ]),
      ])
    );
  }
}

function renderOffers() {
  const host = document.getElementById('home-offers');
  if (!host) return;
  clear(host);
  if (!cachedOffers.length) {
    host.appendChild(el('div', { className: 'empty-state', style: 'grid-column:1/-1;', text: t('no_offers') }));
    return;
  }
  const lang = getLang();
  for (const o of cachedOffers.slice(0, 3)) {
    const priceLine = (o.discounted_price !== null && o.discounted_price !== undefined)
      ? `${o.currency || 'NPR'} ${Number(o.discounted_price).toLocaleString()}`
      : '';
    host.appendChild(
      el('article', { className: 'card' }, [
        el('div', { className: 'card-body' }, [
          el('div', { className: 'meta-inline' }, [
            el('span', { text: o.applicable_category }),
            el('span', { className: 'meta-sep', 'aria-hidden': 'true', text: '·' }),
            el('span', { className: 'tabular', text: `${t('valid_until')}: ${formatDualDate(o.valid_until_ad, lang)}` }),
          ]),
          el('h3', { className: 'card-title', text: pickLang(o, 'title') }),
          el('p', { className: 'card-text', text: pickLang(o, 'description') }),
          priceLine ? el('div', { className: 'card-footer' }, [
            el('strong', { className: 'tabular', text: priceLine }),
            el('a', { href: '/pages/offers.html', className: 'utility-link-btn', style: 'padding:0;font-weight:600;color:var(--accent);', text: t('cta_view_all') }),
          ]) : el('div', { className: 'card-footer' }, [
            el('a', { href: '/pages/contact.html#inquiry', className: 'utility-link-btn', style: 'padding:0;font-weight:600;color:var(--accent);', text: t('cta_enroll') }),
          ]),
        ]),
      ])
    );
  }
}

function renderContactSummary() {
  const host = document.getElementById('home-contact-summary');
  if (!host) return;
  const { settings } = getSiteState();
  clear(host);
  host.appendChild(
    el('div', { className: 'feature-list', style: 'grid-template-columns:1fr;' }, [
      el('div', { className: 'feature-row' }, [
        el('h3', { text: t('office_address') }),
        el('p', { text: pickLang(settings, 'address') }),
      ]),
      el('div', { className: 'feature-row' }, [
        el('h3', { text: t('trial_ground_label') }),
        el('p', { text: pickLang(settings, 'trial_ground') }),
      ]),
      el('div', { className: 'feature-row' }, [
        el('h3', { text: t('fact_phone') }),
        el('p', { className: 'tabular' }, [
          el('a', { href: `tel:${settings.phone_primary}`, text: settings.phone_primary }),
          el('span', { text: ' · ' }),
          el('a', { href: `tel:${settings.phone_secondary}`, text: settings.phone_secondary }),
        ]),
      ]),
    ])
  );
}

(async () => {
  await bootstrapPage('home');
  try {
    const [svcRes, featRes, postRes, offRes] = await Promise.all([
      api.get('/api/v1/services'),
      api.get('/api/v1/posts?featured=1&limit=6'),
      api.get('/api/v1/posts?limit=3'),
      api.get('/api/v1/offers'),
    ]);
    cachedServices = svcRes?.data || [];
    cachedFeatured = featRes?.data || [];
    cachedPosts = postRes?.data || [];
    cachedOffers = offRes?.data || [];
  } catch {
    // Render graceful empty states if API unreachable
  }
  renderAll();
  onLangChange(renderAll);
})();
