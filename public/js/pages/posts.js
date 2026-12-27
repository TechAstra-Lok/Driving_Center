import { api } from '../api.js';
import { formatDualDate } from '../calendar.js';
import { clear, el, safeImage } from '../dom.js';
import { getLang, onLangChange, pickLang, t } from '../i18n.js';
import { bootstrapPage, getSiteState } from '../layout.js';

let activeCat = '';
let searchQuery = '';
let currentPage = 1;
let lastPosts = [];
let lastMeta = { page: 1, pages: 1 };

async function loadPosts() {
  const params = new URLSearchParams({ page: String(currentPage), limit: '9' });
  if (activeCat) params.set('category', activeCat);
  if (searchQuery) params.set('q', searchQuery);
  try {
    const res = await api.get(`/api/v1/posts?${params.toString()}`);
    lastPosts = res?.data || [];
    lastMeta = res?.meta || { page: 1, pages: 1 };
  } catch {
    lastPosts = [];
  }
  renderPosts();
}

function renderCats() {
  const host = document.getElementById('posts-cat-tabs');
  clear(host);
  const { postCategories } = getSiteState();
  const lang = getLang();
  const allBtn = el('button', {
    type: 'button',
    className: `tab-btn${activeCat === '' ? ' active' : ''}`,
    'aria-pressed': activeCat === '' ? 'true' : 'false',
    text: t('all_categories'),
    onClick: () => { activeCat = ''; currentPage = 1; renderCats(); loadPosts(); },
  });
  host.appendChild(allBtn);
  for (const c of postCategories) {
    host.appendChild(
      el('button', {
        type: 'button',
        className: `tab-btn${activeCat === c.slug ? ' active' : ''}`,
        'aria-pressed': activeCat === c.slug ? 'true' : 'false',
        text: lang === 'ne' ? c.name_ne : c.name_en,
        onClick: () => { activeCat = c.slug; currentPage = 1; renderCats(); loadPosts(); },
      })
    );
  }
}

function openModal(post) {
  const lang = getLang();
  const modal = document.getElementById('post-modal');
  document.getElementById('post-modal-title').textContent = pickLang(post, 'title');
  const meta = document.getElementById('post-modal-meta');
  clear(meta);
  meta.appendChild(el('span', { text: lang === 'ne' ? post.category_name_ne : post.category_name_en }));
  meta.appendChild(el('span', { className: 'meta-sep', text: '·' }));
  meta.appendChild(el('span', { className: 'tabular', text: formatDualDate(post.published_date_ad, lang) }));

  const body = document.getElementById('post-modal-body');
  clear(body);
  if (post.featured_image) {
    const wrap = el('div', { style: 'border-radius:10px;overflow:hidden;margin-bottom:1.25rem;aspect-ratio:16/9;' });
    wrap.appendChild(safeImage(post.featured_image, pickLang(post, 'title')));
    body.appendChild(wrap);
  }
  const paragraphs = pickLang(post, 'content').split(/\n\s*\n/).filter(Boolean);
  for (const para of paragraphs) {
    body.appendChild(el('p', { text: para }));
  }
  modal.classList.add('open');
}

function renderPosts() {
  const list = document.getElementById('posts-list');
  const pag = document.getElementById('posts-pagination');
  clear(list);
  clear(pag);
  const lang = getLang();

  if (!lastPosts.length) {
    list.appendChild(el('div', { className: 'empty-state', style: 'grid-column:1/-1;', text: t('no_posts') }));
    return;
  }

  for (const p of lastPosts) {
    list.appendChild(
      el('article', { className: 'card card-interactive' }, [
        el('div', { className: 'card-media card-media-wide' }, [safeImage(p.featured_image, pickLang(p, 'title'))]),
        el('div', { className: 'card-body' }, [
          el('div', { className: 'meta-inline' }, [
            el('span', { text: lang === 'ne' ? p.category_name_ne : p.category_name_en }),
            el('span', { className: 'meta-sep', text: '·' }),
            el('span', { className: 'tabular', text: formatDualDate(p.published_date_ad, lang) }),
          ]),
          el('h2', { className: 'card-title', text: pickLang(p, 'title') }),
          el('p', { className: 'card-text', text: pickLang(p, 'summary') || pickLang(p, 'content').slice(0, 140) }),
          el('div', { className: 'card-footer' }, [
            el('button', {
              type: 'button',
              className: 'utility-link-btn',
              style: 'padding:0;font-weight:600;color:var(--accent);',
              text: t('read_more'),
              onClick: () => openModal(p),
            }),
          ]),
        ]),
      ])
    );
  }

  if (lastMeta.pages > 1) {
    for (let i = 1; i <= lastMeta.pages; i++) {
      pag.appendChild(
        el('button', {
          type: 'button',
          className: `tab-btn${i === lastMeta.page ? ' active' : ''}`,
          text: String(i),
          onClick: () => { currentPage = i; loadPosts(); },
        })
      );
    }
  }
}

(async () => {
  await bootstrapPage('posts');
  renderCats();
  await loadPosts();

  const search = document.getElementById('posts-search');
  let debounce = null;
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      searchQuery = search.value.trim();
      currentPage = 1;
      loadPosts();
    }, 250);
  });

  const modal = document.getElementById('post-modal');
  document.getElementById('post-modal-close').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.classList.remove('open'); });

  const slug = new URLSearchParams(window.location.search).get('slug');
  if (slug) {
    try {
      const res = await api.get(`/api/v1/posts/${encodeURIComponent(slug)}`);
      if (res?.data) openModal(res.data);
    } catch { /* ignore missing slug */ }
  }

  onLangChange(() => {
    renderCats();
    renderPosts();
  });
})();
