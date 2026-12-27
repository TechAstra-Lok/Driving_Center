// Administration Dashboard — Vanilla ES6+ Controller
// Manages all bilingual site content, BS/AD scheduling, settings, inquiries, users, and simulator configs
// via the Python REST v1 backend.

import { api, setAuthToken } from '../api.js';
import { adToBS, bsToAD, getNepalTodayAD } from '../calendar.js';
import { clear, el } from '../dom.js';
import { getLang, onLangChange } from '../i18n.js';
import { bootstrapPage, getSiteState } from '../layout.js';

let currentUser = null;
let needsSetup = false;
let activeTab = 'overview';

function dualDateField(idPrefix, label, initialAd) {
  const adVal = initialAd || getNepalTodayAD();
  let bsVal = '';
  try { bsVal = adToBS(adVal).bs; } catch { bsVal = ''; }

  const adInput = el('input', { id: `${idPrefix}-ad`, type: 'date', value: adVal, required: true });
  const bsInput = el('input', { id: `${idPrefix}-bs`, type: 'text', value: bsVal, placeholder: 'YYYY-MM-DD', maxlength: 10, required: true });
  const hint = el('span', { className: 'field-help tabular' });

  const syncHint = () => {
    try {
      const info = adToBS(adInput.value);
      hint.textContent = `${info.formattedEn} · ${info.formattedNe}`;
    } catch {
      hint.textContent = 'Invalid date';
    }
  };
  adInput.addEventListener('change', () => {
    try { bsInput.value = adToBS(adInput.value).bs; } catch { /* ignore */ }
    syncHint();
  });
  bsInput.addEventListener('change', () => {
    try { adInput.value = bsToAD(bsInput.value).ad; } catch { hint.textContent = 'Invalid BS date (YYYY-MM-DD)'; return; }
    syncHint();
  });
  syncHint();

  return {
    node: el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [el('label', { for: adInput.id, text: `${label} (AD)` }), adInput, hint]),
      el('div', { className: 'field' }, [el('label', { for: bsInput.id, text: `${label} (BS YYYY-MM-DD)` }), bsInput]),
    ]),
    getValues: () => ({ ad: adInput.value, bs: bsInput.value.trim() }),
  };
}

function imageUploaderField(initialUrl = '') {
  const urlInput = el('input', { type: 'text', value: initialUrl, placeholder: '/src/assets/images/... or upload' });
  const fileInput = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  const msg = el('span', { className: 'field-help' });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      msg.textContent = 'Image must be 5 MB or smaller.';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        msg.textContent = 'Uploading...';
        const res = await api.post('/api/v1/admin/uploads', {
          filename: file.name,
          data_base64: String(reader.result),
        });
        urlInput.value = res.data.url;
        msg.textContent = 'Uploaded successfully.';
      } catch (err) {
        msg.textContent = err.message || 'Upload failed.';
      }
    };
    reader.readAsDataURL(file);
  });
  return {
    node: el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [el('label', { text: 'Image URL' }), urlInput]),
      el('div', { className: 'field' }, [el('label', { text: 'Upload Image (JPEG/PNG/WebP ≤ 5 MB)' }), fileInput, msg]),
    ]),
    getUrl: () => urlInput.value.trim(),
  };
}

function renderAuthScreen() {
  const root = document.getElementById('admin-root');
  clear(root);
  const statusBox = el('div', { role: 'status', 'aria-live': 'polite' });

  if (needsSetup) {
    const form = el('form', { className: 'form-grid' }, [
      el('div', { className: 'field' }, [
        el('label', { for: 'setup-name', text: 'Full Name' }),
        el('input', { id: 'setup-name', name: 'full_name', type: 'text', required: true, value: 'Nanda Kumar Prasai' }),
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'setup-email', text: 'Admin Email' }),
        el('input', { id: 'setup-email', name: 'email', type: 'email', required: true, placeholder: 'admin@domain.com' }),
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'setup-pass', text: 'Choose Strong Password (min 8 chars)' }),
        el('input', { id: 'setup-pass', name: 'password', type: 'password', required: true, minlength: 8 }),
      ]),
      statusBox,
      el('button', { type: 'submit', className: 'btn btn-primary', text: 'Create Super Admin Account' }),
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clear(statusBox);
      const fd = new FormData(form);
      try {
        const res = await api.post('/api/v1/auth/setup', {
          full_name: String(fd.get('full_name') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          password: String(fd.get('password') || ''),
        });
        setAuthToken(res.data.token);
        currentUser = res.data.user;
        needsSetup = false;
        renderShell();
      } catch (err) {
        statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
      }
    });
    root.appendChild(
      el('div', { className: 'container section', style: 'max-width:480px;' }, [
        el('div', { className: 'card', style: 'padding:1.75rem;' }, [
          el('h1', { className: 'section-title', style: 'font-size:1.5rem;', text: 'First-Run Admin Setup' }),
          el('p', { className: 'text-muted mt-1 mb-2', text: 'Claim the initial Super Administrator account. This setup locks permanently once submitted.' }),
          form,
        ]),
      ])
    );
    return;
  }

  const form = el('form', { className: 'form-grid' }, [
    el('div', { className: 'field' }, [
      el('label', { for: 'login-email', text: 'Email' }),
      el('input', { id: 'login-email', name: 'email', type: 'email', required: true, autocomplete: 'username' }),
    ]),
    el('div', { className: 'field' }, [
      el('label', { for: 'login-pass', text: 'Password' }),
      el('input', { id: 'login-pass', name: 'password', type: 'password', required: true, autocomplete: 'current-password' }),
    ]),
    statusBox,
    el('button', { type: 'submit', className: 'btn btn-primary', text: 'Sign In' }),
  ]);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clear(statusBox);
    const fd = new FormData(form);
    try {
      const res = await api.post('/api/v1/auth/login', {
        email: String(fd.get('email') || '').trim(),
        password: String(fd.get('password') || ''),
      });
      setAuthToken(res.data.token);
      currentUser = res.data.user;
      renderShell();
    } catch (err) {
      statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
    }
  });
  root.appendChild(
    el('div', { className: 'container section', style: 'max-width:440px;' }, [
      el('div', { className: 'card', style: 'padding:1.75rem;' }, [
        el('h1', { className: 'section-title', style: 'font-size:1.5rem;', text: 'Administrator Sign In' }),
        el('p', { className: 'text-muted mt-1 mb-2', text: 'Sign in to manage bilingual posts, offers, services, inquiries, settings, and simulator configurations.' }),
        form,
      ]),
    ])
  );
}

function renderShell() {
  const root = document.getElementById('admin-root');
  clear(root);

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'posts', label: 'Posts' },
    { id: 'likhit', label: 'Likhit Bank' },
    { id: 'likhit_rules', label: 'Likhit Rules' },
    { id: 'offers', label: 'Offers' },
    { id: 'services', label: 'Services' },
    { id: 'settings', label: 'Business Settings' },
    { id: 'translations', label: 'Translations' },
    { id: 'inquiries', label: 'Inquiries' },
    { id: 'simulator', label: 'Simulator Config' },
    { id: 'users', label: 'Users & Roles' },
    { id: 'audit', label: 'Audit Logs' },
  ];

  const sidebar = el('aside', { className: 'admin-sidebar' }, [
    ...tabs.map((tab) =>
      el('button', {
        type: 'button',
        className: `admin-nav-btn${activeTab === tab.id ? ' active' : ''}`,
        text: tab.label,
        onClick: () => { activeTab = tab.id; renderShell(); },
      })
    ),
    el('button', {
      type: 'button',
      className: 'admin-nav-btn',
      style: 'margin-top:auto;color:var(--danger);',
      text: 'Sign Out',
      onClick: async () => {
        try { await api.post('/api/v1/auth/logout'); } catch { /* ignore */ }
        setAuthToken(null);
        currentUser = null;
        renderAuthScreen();
      },
    }),
  ]);

  const panel = el('section', { className: 'admin-content' });
  root.appendChild(el('div', { className: 'admin-shell' }, [sidebar, panel]));

  panel.appendChild(
    el('div', { className: 'flex-row mb-2', style: 'justify-content:space-between;' }, [
      el('div', {}, [
        el('strong', { text: currentUser.full_name }),
        el('span', { className: 'text-muted', text: ` · ${currentUser.role_label_en}` }),
      ]),
      el('a', { href: '/', className: 'btn btn-ghost btn-sm', text: 'View Live Website' }),
    ])
  );

  const body = el('div');
  panel.appendChild(body);

  if (activeTab === 'overview') loadOverview(body);
  else if (activeTab === 'posts') loadPostsAdmin(body);
  else if (activeTab === 'likhit') loadLikhitAdmin(body);
  else if (activeTab === 'likhit_rules') loadLikhitRulesAdmin(body);
  else if (activeTab === 'offers') loadOffersAdmin(body);
  else if (activeTab === 'services') loadServicesAdmin(body);
  else if (activeTab === 'settings') loadSettingsAdmin(body);
  else if (activeTab === 'translations') loadTranslationsAdmin(body);
  else if (activeTab === 'inquiries') loadInquiriesAdmin(body);
  else if (activeTab === 'simulator') loadSimulatorAdmin(body);
  else if (activeTab === 'users') loadUsersAdmin(body);
  else if (activeTab === 'audit') loadAuditAdmin(body);
}

async function loadOverview(host) {
  try {
    const res = await api.get('/api/v1/admin/overview');
    const d = res.data;
    host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Dashboard Overview' }));
    host.appendChild(
      el('div', { className: 'kpi-row' }, [
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'Total Inquiries' }), el('p', { className: 'kpi-num', text: String(d.total_inquiries) })]),
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'New Inquiries' }), el('p', { className: 'kpi-num', text: String(d.new_inquiries) })]),
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'Published Posts' }), el('p', { className: 'kpi-num', text: String(d.published_posts) })]),
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'Featured Posts' }), el('p', { className: 'kpi-num', text: String(d.featured_posts || 0) })]),
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'Likhit Questions' }), el('p', { className: 'kpi-num', text: String(d.likhit_questions || 0) })]),
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'Active Offers' }), el('p', { className: 'kpi-num', text: String(d.active_offers) })]),
        el('div', { className: 'kpi-card' }, [el('p', { className: 'kpi-label', text: 'Simulator Runs' }), el('p', { className: 'kpi-num', text: String(d.simulator_runs) })]),
      ])
    );
    host.appendChild(
      el('div', { className: 'card', style: 'padding:1.25rem;' }, [
        el('div', { className: 'fact-label', text: 'Current Nepal Date & Time (Asia/Kathmandu)' }),
        el('div', { className: 'fact-value tabular mt-1', text: `${d.nepal.formatted_en} · ${d.nepal.formatted_ne} · ${d.nepal.ad} · ${d.nepal.time_12h}` }),
      ])
    );
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadPostsAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Manage Bilingual Posts' }));
  const { postCategories } = getSiteState();
  let editing = null;
  const editorWrap = el('div', { className: 'card mb-2', style: 'padding:1.25rem;' });
  const listWrap = el('div');
  host.appendChild(editorWrap);
  host.appendChild(listWrap);

  const renderEditor = () => {
    clear(editorWrap);
    const p = editing || {};
    const statusBox = el('div');
    const dateField = dualDateField('post-date', 'Publication Date', p.published_date_ad);
    const imgField = imageUploaderField(p.featured_image || '');
    const form = el('form', { className: 'form-grid' }, [
      el('h2', { className: 'card-title', text: p.id ? `Edit Post #${p.id}` : 'Publish New Bilingual Post' }),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Title (English)' }), el('input', { name: 'title_en', required: true, value: p.title_en || '' })]),
        el('div', { className: 'field' }, [el('label', { text: 'शीर्षक (नेपाली)' }), el('input', { name: 'title_ne', value: p.title_ne || '' })]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Category' }), el('select', { name: 'category_slug' }, postCategories.map((c) => el('option', { value: c.slug, text: c.name_en, selected: c.slug === p.category_slug })))]),
        el('div', { className: 'field' }, [el('label', { text: 'Status' }), el('select', { name: 'status' }, [
          el('option', { value: 'published', text: 'Published', selected: (p.status || 'published') === 'published' }),
          el('option', { value: 'draft', text: 'Draft', selected: p.status === 'draft' }),
        ])]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('label', { style: 'display:flex;align-items:center;gap:0.5rem;font-size:0.92rem;font-weight:600;cursor:pointer;' }, [
          el('input', { type: 'checkbox', name: 'is_featured', checked: Boolean(p.is_featured) }),
          el('span', { text: 'Feature this post on the Home Page' }),
        ]),
        el('div', { className: 'field' }, [
          el('label', { text: 'Featured Display Order (lower shows first)' }),
          el('input', { name: 'featured_order', type: 'number', min: 0, max: 999, value: p.featured_order ?? 100 }),
        ]),
      ]),
      dateField.node,
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Schedule Publish At (AD YYYY-MM-DD, optional)' }), el('input', { name: 'publish_at_ad', type: 'date', value: p.publish_at_ad || '' })]),
        el('div', { className: 'field' }, [el('label', { text: 'Expire / Hide After (AD YYYY-MM-DD, optional)' }), el('input', { name: 'expire_at_ad', type: 'date', value: p.expire_at_ad || '' })]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Summary (English)' }), el('input', { name: 'summary_en', value: p.summary_en || '' })]),
        el('div', { className: 'field' }, [el('label', { text: 'सारांश (नेपाली)' }), el('input', { name: 'summary_ne', value: p.summary_ne || '' })]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Content (English)' }), el('textarea', { name: 'content_en', required: true }, [p.content_en || ''])]),
        el('div', { className: 'field' }, [el('label', { text: 'विवरण (नेपाली)' }), el('textarea', { name: 'content_ne' }, [p.content_ne || ''])]),
      ]),
      imgField.node,
      statusBox,
      el('div', { className: 'flex-row' }, [
        el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: p.id ? 'Update Post' : 'Publish Post' }),
        p.id ? el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Cancel Edit', onClick: () => { editing = null; renderEditor(); } }) : null,
      ]),
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clear(statusBox);
      const fd = new FormData(form);
      const dates = dateField.getValues();
      const payload = {
        title_en: String(fd.get('title_en') || '').trim(),
        title_ne: String(fd.get('title_ne') || '').trim(),
        summary_en: String(fd.get('summary_en') || '').trim(),
        summary_ne: String(fd.get('summary_ne') || '').trim(),
        content_en: String(fd.get('content_en') || '').trim(),
        content_ne: String(fd.get('content_ne') || '').trim(),
        category_slug: String(fd.get('category_slug') || ''),
        status: String(fd.get('status') || 'published'),
        is_featured: Boolean(form.querySelector('input[name="is_featured"]')?.checked),
        featured_order: Number(fd.get('featured_order') ?? 100),
        publish_at_ad: String(fd.get('publish_at_ad') || '').trim(),
        expire_at_ad: String(fd.get('expire_at_ad') || '').trim(),
        published_date_ad: dates.ad,
        published_date_bs: dates.bs,
        featured_image: imgField.getUrl(),
        slug: p.slug || String(fd.get('title_en') || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      };
      try {
        if (p.id) await api.put(`/api/v1/admin/posts/${p.id}`, payload);
        else await api.post('/api/v1/admin/posts', payload);
        editing = null;
        renderEditor();
        loadList();
      } catch (err) {
        statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
      }
    });
    editorWrap.appendChild(form);
  };

  const loadList = async () => {
    clear(listWrap);
    try {
      const res = await api.get('/api/v1/admin/posts?limit=50');
      const rows = res.data || [];
      listWrap.appendChild(
        el('div', { className: 'table-wrap' }, [
          el('table', {}, [
            el('thead', {}, [el('tr', {}, ['Title (EN / NE)', 'Category', 'Date (BS / AD)', 'Status', 'Featured', 'Actions'].map((h) => el('th', { text: h })))]),
            el('tbody', {}, rows.map((r) => el('tr', {}, [
              el('td', {}, [el('strong', { text: r.title_en }), el('div', { className: 'field-help', text: r.title_ne || '—' })]),
              el('td', { text: r.category_name_en }),
              el('td', { className: 'tabular', text: `${r.published_date_bs} / ${r.published_date_ad}` }),
              el('td', { text: r.status }),
              el('td', {}, [
                el('button', {
                  type: 'button',
                  className: 'btn btn-ghost btn-sm',
                  style: r.is_featured ? 'color:var(--signal-amber);font-weight:700;' : '',
                  text: r.is_featured ? 'Featured' : 'Set Featured',
                  onClick: async () => {
                    await api.put(`/api/v1/admin/posts/${r.id}`, {
                      title_en: r.title_en, title_ne: r.title_ne,
                      summary_en: r.summary_en, summary_ne: r.summary_ne,
                      content_en: r.content_en, content_ne: r.content_ne,
                      category_slug: r.category_slug, status: r.status,
                      is_featured: !r.is_featured,
                      featured_order: r.featured_order ?? 100,
                      publish_at_ad: r.publish_at_ad || '',
                      expire_at_ad: r.expire_at_ad || '',
                      published_date_ad: r.published_date_ad,
                      published_date_bs: r.published_date_bs,
                      featured_image: r.featured_image,
                      slug: r.slug,
                    });
                    loadList();
                  },
                }),
                r.is_featured ? el('div', { className: 'field-help tabular', text: `Order #${r.featured_order ?? 100}` }) : null,
              ]),
              el('td', {}, [
                el('div', { className: 'flex-row' }, [
                  el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Edit', onClick: () => { editing = r; renderEditor(); window.scrollTo(0, 0); } }),
                  el('button', { type: 'button', className: 'btn btn-ghost btn-sm', style: 'color:var(--danger);', text: 'Delete', onClick: async () => {
                    await api.del(`/api/v1/admin/posts/${r.id}`);
                    loadList();
                  } }),
                ]),
              ]),
            ]))),
          ]),
        ])
      );
    } catch (err) {
      listWrap.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
    }
  };

  renderEditor();
  loadList();
}

async function loadOffersAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Manage Offers & Promotions' }));
  let editing = null;
  const editorWrap = el('div', { className: 'card mb-2', style: 'padding:1.25rem;' });
  const listWrap = el('div');
  host.appendChild(editorWrap);
  host.appendChild(listWrap);

  const renderEditor = () => {
    clear(editorWrap);
    const o = editing || {};
    const statusBox = el('div');
    const fromField = dualDateField('offer-from', 'Valid From', o.valid_from_ad);
    const untilField = dualDateField('offer-until', 'Valid Until', o.valid_until_ad);
    const form = el('form', { className: 'form-grid' }, [
      el('h2', { className: 'card-title', text: o.id ? `Edit Offer #${o.id}` : 'Create Bilingual Offer' }),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Title (English)' }), el('input', { name: 'title_en', required: true, value: o.title_en || '' })]),
        el('div', { className: 'field' }, [el('label', { text: 'शीर्षक (नेपाली)' }), el('input', { name: 'title_ne', value: o.title_ne || '' })]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Description (English)' }), el('textarea', { name: 'description_en', required: true }, [o.description_en || ''])]),
        el('div', { className: 'field' }, [el('label', { text: 'विवरण (नेपाली)' }), el('textarea', { name: 'description_ne' }, [o.description_ne || ''])]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Category' }), el('select', { name: 'applicable_category' }, ['ALL', 'B', 'A/K', 'G', 'F'].map((c) => el('option', { value: c, text: c, selected: (o.applicable_category || 'ALL') === c })))]),
        el('div', { className: 'field' }, [el('label', { text: 'Active Status' }), el('select', { name: 'is_active' }, [
          el('option', { value: '1', text: 'Active', selected: o.is_active !== 0 }),
          el('option', { value: '0', text: 'Hidden', selected: o.is_active === 0 }),
        ])]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Original Price (NPR, optional)' }), el('input', { name: 'original_price', type: 'number', min: 0, value: o.original_price ?? '' })]),
        el('div', { className: 'field' }, [el('label', { text: 'Discounted Price (NPR, optional)' }), el('input', { name: 'discounted_price', type: 'number', min: 0, value: o.discounted_price ?? '' })]),
      ]),
      fromField.node,
      untilField.node,
      statusBox,
      el('div', { className: 'flex-row' }, [
        el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: o.id ? 'Update Offer' : 'Save Offer' }),
        o.id ? el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Cancel', onClick: () => { editing = null; renderEditor(); } }) : null,
      ]),
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clear(statusBox);
      const fd = new FormData(form);
      const f = fromField.getValues();
      const u = untilField.getValues();
      const payload = {
        title_en: String(fd.get('title_en') || '').trim(),
        title_ne: String(fd.get('title_ne') || '').trim(),
        description_en: String(fd.get('description_en') || '').trim(),
        description_ne: String(fd.get('description_ne') || '').trim(),
        applicable_category: String(fd.get('applicable_category') || 'ALL'),
        is_active: fd.get('is_active') === '1',
        original_price: fd.get('original_price') === '' ? null : Number(fd.get('original_price')),
        discounted_price: fd.get('discounted_price') === '' ? null : Number(fd.get('discounted_price')),
        valid_from_ad: f.ad,
        valid_until_ad: u.ad,
      };
      try {
        if (o.id) await api.put(`/api/v1/admin/offers/${o.id}`, payload);
        else await api.post('/api/v1/admin/offers', payload);
        editing = null;
        renderEditor();
        loadList();
      } catch (err) {
        statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
      }
    });
    editorWrap.appendChild(form);
  };

  const loadList = async () => {
    clear(listWrap);
    try {
      const res = await api.get('/api/v1/admin/offers');
      const rows = res.data || [];
      if (!rows.length) {
        listWrap.appendChild(el('div', { className: 'empty-state', text: 'No offers created yet.' }));
        return;
      }
      listWrap.appendChild(
        el('div', { className: 'table-wrap' }, [
          el('table', {}, [
            el('thead', {}, [el('tr', {}, ['Title', 'Category', 'Validity (BS)', 'Active', 'Actions'].map((h) => el('th', { text: h })))]),
            el('tbody', {}, rows.map((r) => el('tr', {}, [
              el('td', { text: r.title_en }),
              el('td', { text: r.applicable_category }),
              el('td', { className: 'tabular', text: `${r.valid_from_bs} → ${r.valid_until_bs}` }),
              el('td', { text: r.is_active ? 'Yes' : 'No' }),
              el('td', {}, [
                el('div', { className: 'flex-row' }, [
                  el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Edit', onClick: () => { editing = r; renderEditor(); } }),
                  el('button', { type: 'button', className: 'btn btn-ghost btn-sm', style: 'color:var(--danger);', text: 'Delete', onClick: async () => { await api.del(`/api/v1/admin/offers/${r.id}`); loadList(); } }),
                ]),
              ]),
            ]))),
          ]),
        ])
      );
    } catch (err) {
      listWrap.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
    }
  };
  renderEditor();
  loadList();
}

async function loadServicesAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Manage Services & Categories' }));
  try {
    const res = await api.get('/api/v1/admin/services');
    for (const c of res.data.categories) {
      const msg = el('span', { className: 'field-help' });
      const form = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.25rem;' }, [
        el('strong', { text: `${c.code} — ${c.name_en}` }),
        el('div', { className: 'form-grid form-grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Name (EN)' }), el('input', { name: 'name_en', value: c.name_en, required: true })]),
          el('div', { className: 'field' }, [el('label', { text: 'नाम (NE)' }), el('input', { name: 'name_ne', value: c.name_ne, required: true })]),
        ]),
        el('div', { className: 'form-grid form-grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Description (EN)' }), el('textarea', { name: 'description_en', required: true }, [c.description_en])]),
          el('div', { className: 'field' }, [el('label', { text: 'विवरण (NE)' }), el('textarea', { name: 'description_ne', required: true }, [c.description_ne])]),
        ]),
        el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Save Category' }), msg]),
      ]);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await api.put(`/api/v1/admin/services/categories/${c.id}`, {
            name_en: fd.get('name_en'), name_ne: fd.get('name_ne'),
            description_en: fd.get('description_en'), description_ne: fd.get('description_ne'),
            image_url: c.image_url,
          });
          msg.textContent = 'Saved.';
        } catch (err) { msg.textContent = err.message; }
      });
      host.appendChild(form);
    }
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadSettingsAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Business Settings & Contact Information' }));
  try {
    const res = await api.get('/api/v1/admin/settings');
    const s = res.data;
    const statusBox = el('div');
    const field = (label, name, val, textarea = false) =>
      el('div', { className: 'field' }, [
        el('label', { text: label }),
        textarea ? el('textarea', { name }, [val || '']) : el('input', { name, value: val || '' }),
      ]);

    const form = el('form', { className: 'card form-grid', style: 'padding:1.5rem;' }, [
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Business Name (EN)', 'business_name_en', s.business_name_en),
        field('व्यवसायको नाम (NE)', 'business_name_ne', s.business_name_ne),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Owner Name', 'owner_name', s.owner_name),
        field('Email', 'email', s.email),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Primary Phone', 'phone_primary', s.phone_primary),
        field('Secondary Phone', 'phone_secondary', s.phone_secondary),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Address (EN)', 'address_en', s.address_en, true),
        field('ठेगाना (NE)', 'address_ne', s.address_ne, true),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Trial Ground (EN)', 'trial_ground_en', s.trial_ground_en),
        field('ट्रायल ग्राउन्ड (NE)', 'trial_ground_ne', s.trial_ground_ne),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Hero Headline (EN)', 'hero_headline_en', s.hero_headline_en),
        field('मुख्य शीर्षक (NE)', 'hero_headline_ne', s.hero_headline_ne),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Hero Subtitle (EN)', 'hero_subtitle_en', s.hero_subtitle_en),
        field('उपशीर्षक (NE)', 'hero_subtitle_ne', s.hero_subtitle_ne),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Office Hours (EN)', 'office_hours_en', s.office_hours_en),
        field('कार्यालय समय (NE)', 'office_hours_ne', s.office_hours_ne),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        field('Office Notice (EN)', 'office_notice_en', s.office_notice_en),
        field('कार्यालय सूचना (NE)', 'office_notice_ne', s.office_notice_ne),
      ]),
      el('div', { className: 'field', style: 'max-width:260px;' }, [
        el('label', { text: 'Featured Updates shown on Homepage (1–6)' }),
        el('input', { name: 'featured_posts_limit', type: 'number', min: 1, max: 6, value: s.featured_posts_limit ?? 3 }),
      ]),
      statusBox,
      el('div', {}, [el('button', { type: 'submit', className: 'btn btn-primary', text: 'Save Settings' })]),
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clear(statusBox);
      const fd = new FormData(form);
      const payload = {};
      for (const [k, v] of fd.entries()) payload[k] = String(v);
      try {
        await api.put('/api/v1/admin/settings', payload);
        statusBox.appendChild(el('div', { className: 'alert alert-success', text: 'Business settings saved to Python database.' }));
      } catch (err) {
        statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
      }
    });
    host.appendChild(form);
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadTranslationsAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Bilingual Translation Overrides' }));
  const statusBox = el('div');
  const form = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.25rem;' }, [
    el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [el('label', { text: 'Key (e.g. hero_headline)' }), el('input', { name: 'key', required: true })]),
      el('div', { className: 'field' }, [el('label', { text: 'Namespace' }), el('input', { name: 'namespace', value: 'common' })]),
    ]),
    el('div', { className: 'form-grid form-grid-2' }, [
      el('div', { className: 'field' }, [el('label', { text: 'English Value' }), el('input', { name: 'value_en', required: true })]),
      el('div', { className: 'field' }, [el('label', { text: 'नेपाली मान' }), el('input', { name: 'value_ne', required: true })]),
    ]),
    statusBox,
    el('div', {}, [el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Save Translation Override' })]),
  ]);
  const listWrap = el('div');
  const loadList = async () => {
    clear(listWrap);
    const res = await api.get('/api/v1/admin/translations');
    const rows = res.data || [];
    if (!rows.length) {
      listWrap.appendChild(el('div', { className: 'empty-state', text: 'No custom overrides yet. Static locale JSON files are active.' }));
      return;
    }
    listWrap.appendChild(el('div', { className: 'table-wrap' }, [
      el('table', {}, [
        el('thead', {}, [el('tr', {}, ['Key', 'English', 'Nepali'].map((h) => el('th', { text: h })))]),
        el('tbody', {}, rows.map((r) => el('tr', {}, [el('td', { className: 'mono', text: r.key }), el('td', { text: r.value_en }), el('td', { text: r.value_ne })]))),
      ]),
    ]));
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clear(statusBox);
    const fd = new FormData(form);
    try {
      await api.put('/api/v1/admin/translations', Object.fromEntries(fd.entries()));
      statusBox.appendChild(el('div', { className: 'alert alert-success', text: 'Translation saved.' }));
      form.reset();
      loadList();
    } catch (err) {
      statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
    }
  });
  host.appendChild(form);
  host.appendChild(listWrap);
  try { await loadList(); } catch (err) { host.appendChild(el('div', { className: 'alert alert-error', text: err.message })); }
}

async function loadInquiriesAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Student Inquiries' }));
  try {
    const res = await api.get('/api/v1/admin/inquiries');
    const rows = res.data || [];
    if (!rows.length) {
      host.appendChild(el('div', { className: 'empty-state', text: 'No student inquiries received yet.' }));
      return;
    }
    host.appendChild(
      el('div', { className: 'table-wrap' }, [
        el('table', {}, [
          el('thead', {}, [el('tr', {}, ['Student', 'Category / Vehicle', 'Date (BS / AD)', 'Message', 'Status'].map((h) => el('th', { text: h })))]),
          el('tbody', {}, rows.map((r) => {
            const sel = el('select', {}, ['new', 'contacted', 'interested', 'enrolled', 'closed'].map((st) =>
              el('option', { value: st, text: st, selected: st === r.status })
            ));
            sel.addEventListener('change', async () => {
              await api.patch(`/api/v1/admin/inquiries/${r.id}`, { status: sel.value, admin_notes: r.admin_notes || '' });
            });
            return el('tr', {}, [
              el('td', {}, [el('strong', { text: r.full_name }), el('div', { className: 'field-help tabular', text: `${r.mobile}${r.email ? ' · ' + r.email : ''}` })]),
              el('td', { text: `${r.category_code || '—'} / ${r.vehicle_type || '—'}` }),
              el('td', { className: 'tabular', text: `${r.submitted_date_bs} / ${r.submitted_date_ad}` }),
              el('td', { text: r.message || '—' }),
              el('td', {}, [sel]),
            ]);
          })),
        ]),
      ])
    );
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadSimulatorAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Simulator Vehicles, Levels & Layouts' }));
  try {
    const res = await api.get('/api/v1/admin/simulator/layouts');
    const sc = res.data.scoring;
    const scMsg = el('span', { className: 'field-help' });
    const scForm = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.25rem;' }, [
      el('h2', { className: 'card-title', text: 'Practice Scoring Rules' }),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Starting Score' }), el('input', { name: 'starting_score', type: 'number', value: sc.starting_score })]),
        el('div', { className: 'field' }, [el('label', { text: 'Practice Pass Threshold' }), el('input', { name: 'pass_threshold', type: 'number', value: sc.pass_threshold })]),
        el('div', { className: 'field' }, [el('label', { text: 'Line Touch Penalty' }), el('input', { name: 'line_touch_penalty', type: 'number', value: sc.line_touch_penalty })]),
        el('div', { className: 'field' }, [el('label', { text: 'Plank Drop Penalty' }), el('input', { name: 'plank_drop_penalty', type: 'number', value: sc.plank_drop_penalty })]),
        el('div', { className: 'field' }, [el('label', { text: 'Garage Outside Penalty' }), el('input', { name: 'garage_outside_penalty', type: 'number', value: sc.garage_outside_penalty })]),
        el('div', { className: 'field' }, [el('label', { text: 'Rollback Penalty' }), el('input', { name: 'rollback_penalty', type: 'number', value: sc.rollback_penalty })]),
      ]),
      el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Save Scoring Rules' }), scMsg]),
    ]);
    scForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(scForm);
      try {
        await api.put('/api/v1/admin/simulator/scoring', {
          ...sc,
          starting_score: Number(fd.get('starting_score')),
          pass_threshold: Number(fd.get('pass_threshold')),
          line_touch_penalty: Number(fd.get('line_touch_penalty')),
          plank_drop_penalty: Number(fd.get('plank_drop_penalty')),
          garage_outside_penalty: Number(fd.get('garage_outside_penalty')),
          rollback_penalty: Number(fd.get('rollback_penalty')),
        });
        scMsg.textContent = 'Scoring rules updated.';
      } catch (err) { scMsg.textContent = err.message; }
    });
    host.appendChild(scForm);

    // Vehicles configuration
    host.appendChild(el('h2', { className: 'card-title mt-2 mb-1', text: 'Simulator Vehicles' }));
    for (const v of res.data.vehicles || []) {
      const msg = el('span', { className: 'field-help' });
      const vForm = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.1rem;' }, [
        el('div', { className: 'flex-row', style: 'justify-content:space-between;' }, [
          el('strong', { text: `${v.name_en} (${v.code})` }),
          el('label', { style: 'display:flex;align-items:center;gap:0.4rem;font-size:0.85rem;' }, [
            el('input', { type: 'checkbox', name: 'is_enabled', checked: Boolean(v.is_enabled) }),
            el('span', { text: 'Enabled' }),
          ]),
        ]),
        el('div', { className: 'form-grid form-grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Name (EN)' }), el('input', { name: 'name_en', value: v.name_en, required: true })]),
          el('div', { className: 'field' }, [el('label', { text: 'Name (NE)' }), el('input', { name: 'name_ne', value: v.name_ne || '' })]),
          el('div', { className: 'field' }, [el('label', { text: 'Max Speed (km/h)' }), el('input', { name: 'max_speed_kmh', type: 'number', step: '0.5', value: v.max_speed_kmh })]),
          el('div', { className: 'field' }, [el('label', { text: 'Max Steer (deg)' }), el('input', { name: 'max_steer_deg', type: 'number', step: '1', value: v.max_steer_deg })]),
          el('div', { className: 'field' }, [el('label', { text: 'Acceleration (m/s²)' }), el('input', { name: 'acceleration_ms2', type: 'number', step: '0.1', value: v.acceleration_ms2 })]),
          el('div', { className: 'field' }, [el('label', { text: 'Braking (m/s²)' }), el('input', { name: 'braking_ms2', type: 'number', step: '0.1', value: v.braking_ms2 })]),
        ]),
        el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-secondary btn-sm', text: 'Save Vehicle' }), msg]),
      ]);
      vForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(vForm);
        try {
          await api.put(`/api/v1/admin/simulator/vehicles/${v.code}`, {
            name_en: String(fd.get('name_en') || '').trim(),
            name_ne: String(fd.get('name_ne') || '').trim(),
            max_speed_kmh: Number(fd.get('max_speed_kmh')),
            max_steer_deg: Number(fd.get('max_steer_deg')),
            acceleration_ms2: Number(fd.get('acceleration_ms2')),
            braking_ms2: Number(fd.get('braking_ms2')),
            turning_radius_m: Number(v.turning_radius_m || 5.0),
            is_enabled: Boolean(vForm.querySelector('input[name="is_enabled"]')?.checked),
          });
          msg.textContent = 'Vehicle saved.';
        } catch (err) { msg.textContent = err.message; }
      });
      host.appendChild(vForm);
    }

    // Levels & 5 Parking Challenges configuration
    host.appendChild(el('h2', { className: 'card-title mt-2 mb-1', text: 'Simulator Levels & 5 Parking Challenges' }));
    for (const lv of res.data.levels || []) {
      const ta = el('textarea', { className: 'mono', style: 'min-height:70px;font-size:0.8rem;' }, [JSON.stringify(lv.params || {}, null, 2)]);
      const msg = el('span', { className: 'field-help' });
      const lForm = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.1rem;' }, [
        el('div', { className: 'flex-row', style: 'justify-content:space-between;' }, [
          el('strong', { text: `${lv.name_en} (${lv.code} · ${lv.mode})` }),
          el('label', { style: 'display:flex;align-items:center;gap:0.4rem;font-size:0.85rem;' }, [
            el('input', { type: 'checkbox', name: 'is_enabled', checked: Boolean(lv.is_enabled) }),
            el('span', { text: 'Enabled' }),
          ]),
        ]),
        el('div', { className: 'form-grid form-grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Name (EN)' }), el('input', { name: 'name_en', value: lv.name_en, required: true })]),
          el('div', { className: 'field' }, [el('label', { text: 'Name (NE)' }), el('input', { name: 'name_ne', value: lv.name_ne || '' })]),
        ]),
        el('div', { className: 'field' }, [el('label', { text: 'Level Parameters (JSON)' }), ta]),
        el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-secondary btn-sm', text: 'Save Level' }), msg]),
      ]);
      lForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(lForm);
        try {
          const parsed = JSON.parse(ta.value);
          await api.put(`/api/v1/admin/simulator/levels/${lv.code}`, {
            name_en: String(fd.get('name_en') || '').trim(),
            name_ne: String(fd.get('name_ne') || '').trim(),
            description_en: lv.description_en || '',
            description_ne: lv.description_ne || '',
            params: parsed,
            sort_order: Number(lv.sort_order || 10),
            is_enabled: Boolean(lForm.querySelector('input[name="is_enabled"]')?.checked),
          });
          msg.textContent = 'Level saved.';
        } catch (err) { msg.textContent = err.message; }
      });
      host.appendChild(lForm);
    }

    host.appendChild(el('h2', { className: 'card-title mt-2 mb-1', text: 'Trial Ground Layouts' }));
    for (const lay of res.data.layouts) {
      const ta = el('textarea', { className: 'mono', style: 'min-height:140px;font-size:0.82rem;' }, [JSON.stringify(lay.config, null, 2)]);
      const msg = el('span', { className: 'field-help' });
      const card = el('div', { className: 'card mb-2 form-grid', style: 'padding:1.25rem;' }, [
        el('strong', { text: `${lay.name_en} (${lay.code})` }),
        el('p', { className: 'field-help', text: lay.verification_note_en }),
        ta,
        el('div', { className: 'flex-row' }, [
          el('button', { type: 'button', className: 'btn btn-secondary btn-sm', text: 'Save Layout Geometry', onClick: async () => {
            try {
              const cfg = JSON.parse(ta.value);
              await api.put(`/api/v1/admin/simulator/layouts/${lay.code}`, {
                name_en: lay.name_en, name_ne: lay.name_ne,
                is_official_reference: Boolean(lay.is_official_reference),
                verification_note_en: lay.verification_note_en,
                verification_note_ne: lay.verification_note_ne,
                config: cfg,
              });
              msg.textContent = 'Layout updated.';
            } catch (err) { msg.textContent = err.message; }
          } }),
          msg,
        ]),
      ]);
      host.appendChild(card);
    }
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadUsersAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Users & Roles' }));
  try {
    const res = await api.get('/api/v1/admin/users');
    const msg = el('span', { className: 'field-help' });
    const form = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.25rem;' }, [
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Full Name' }), el('input', { name: 'full_name', required: true })]),
        el('div', { className: 'field' }, [el('label', { text: 'Email' }), el('input', { name: 'email', type: 'email', required: true })]),
        el('div', { className: 'field' }, [el('label', { text: 'Password (min 8 chars)' }), el('input', { name: 'password', type: 'password', required: true, minlength: 8 })]),
        el('div', { className: 'field' }, [el('label', { text: 'Role' }), el('select', { name: 'role' }, [
          el('option', { value: 'staff', text: 'Staff' }),
          el('option', { value: 'content_admin', text: 'Content Administrator' }),
          el('option', { value: 'super_admin', text: 'Super Administrator' }),
        ])]),
      ]),
      el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Add User' }), msg]),
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post('/api/v1/admin/users', Object.fromEntries(new FormData(form).entries()));
        msg.textContent = 'User added.';
        activeTab = 'users';
        renderShell();
      } catch (err) { msg.textContent = err.message; }
    });
    host.appendChild(form);
    host.appendChild(
      el('div', { className: 'table-wrap' }, [
        el('table', {}, [
          el('thead', {}, [el('tr', {}, ['Name', 'Email', 'Role', 'Last Login'].map((h) => el('th', { text: h })))]),
          el('tbody', {}, (res.data || []).map((u) => el('tr', {}, [
            el('td', { text: u.full_name }), el('td', { text: u.email }),
            el('td', { text: u.role_label_en }), el('td', { className: 'tabular', text: u.last_login_utc || 'Never' }),
          ]))),
        ]),
      ])
    );
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadAuditAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Audit Logs' }));
  try {
    const res = await api.get('/api/v1/admin/audit-logs');
    host.appendChild(
      el('div', { className: 'table-wrap' }, [
        el('table', {}, [
          el('thead', {}, [el('tr', {}, ['Time (UTC)', 'User', 'Action', 'Entity', 'Summary'].map((h) => el('th', { text: h })))]),
          el('tbody', {}, (res.data || []).map((r) => el('tr', {}, [
            el('td', { className: 'mono', text: r.created_at_utc }),
            el('td', { text: r.user_email || 'system' }),
            el('td', { text: r.action }),
            el('td', { text: `${r.entity_type}#${r.entity_id}` }),
            el('td', { text: r.summary }),
          ]))),
        ]),
      ])
    );
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

async function loadLikhitAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Manage Likhit Exam Questions' }));
  let editing = null;
  let filterStatus = 'all';
  const editorWrap = el('div', { className: 'card mb-2', style: 'padding:1.25rem;' });
  const importWrap = el('div', { className: 'card mb-2', style: 'padding:1.25rem;' });
  const filterWrap = el('div', { className: 'flex-row mb-2', style: 'justify-content:space-between;' });
  const listWrap = el('div');
  host.appendChild(editorWrap);
  host.appendChild(importWrap);
  host.appendChild(filterWrap);
  host.appendChild(listWrap);

  const topics = [
    ['driving_knowledge', 'Driving Knowledge'],
    ['traffic_signs', 'Traffic Signs'],
    ['vehicle_rules', 'Vehicle Act & Rules'],
    ['technical', 'Technical / Mechanical'],
    ['accident_safety', 'Accident & First Aid'],
    ['environment', 'Environment & Pollution'],
  ];
  const signCodes = [
    '', 'stop', 'no_entry', 'no_parking', 'no_stopping', 'no_uturn', 'no_horn',
    'speed_limit_40', 'zebra_crossing', 'school_ahead', 'give_way', 'roundabout',
    'no_overtaking', 'steep_hill', 'men_at_work', 'no_left_turn', 'parking_allowed',
    'mandatory_straight', 'mandatory_left', 'no_right_turn', 'one_way', 't_junction',
    'y_junction', 'crossroad', 'narrow_bridge', 'slippery_road', 'falling_rocks',
    'traffic_light_ahead', 'hospital', 'petrol_pump', 'height_limit_4_4m',
    'width_limit_1_8m', 'speed_limit_end',
  ];

  // JSON Export & Bulk Import panel
  const importStatus = el('div');
  const importTa = el('textarea', {
    className: 'mono',
    style: 'min-height:90px;font-size:0.8rem;',
    placeholder: '{ "questions": [ { "question_en": "...", "question_ne": "...", "options_en": ["A","B","C","D"], "options_ne": ["क","ख","ग","घ"], "correct_index": 0, "topic": "driving_knowledge", "category_scope": "ALL", "difficulty": "medium", "source_ref": "Official PDF p.12", "verification_status": "verified" } ] }',
  });
  const importFile = el('input', { type: 'file', accept: 'application/json' });
  importFile.addEventListener('change', () => {
    const f = importFile.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { importTa.value = String(reader.result || ''); };
    reader.readAsText(f);
  });
  importWrap.appendChild(el('div', { className: 'form-grid' }, [
    el('div', { className: 'flex-row', style: 'justify-content:space-between;' }, [
      el('h2', { className: 'card-title', text: 'Bulk JSON Import & Export (500+ PDF Bank)' }),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: 'Export Bank JSON',
        onClick: async () => {
          try {
            const res = await api.get('/api/v1/admin/likhit/export');
            const blob = new Blob([JSON.stringify(res.data || res, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `likhit-bank-${getNepalTodayAD()}.json`;
            a.click();
            URL.revokeObjectURL(url);
          } catch (err) {
            clear(importStatus);
            importStatus.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
          }
        },
      }),
    ]),
    importFile,
    importTa,
    importStatus,
    el('div', {}, [
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: 'Import Questions JSON',
        onClick: async () => {
          clear(importStatus);
          try {
            const parsed = JSON.parse(importTa.value);
            const payload = Array.isArray(parsed) ? { questions: parsed } : parsed;
            const res = await api.post('/api/v1/admin/likhit/import', payload);
            importStatus.appendChild(el('div', {
              className: 'alert alert-success',
              text: `Imported ${res.data.inserted} questions (${res.data.skipped} skipped duplicates/invalid).`,
            }));
            loadList();
          } catch (err) {
            importStatus.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
          }
        },
      }),
    ]),
  ]));

  const statusSel = el('select', {}, [
    el('option', { value: 'all', text: 'All Verification Statuses' }),
    el('option', { value: 'verified', text: 'Verified Only' }),
    el('option', { value: 'pending_review', text: 'Pending Review Only' }),
  ]);
  statusSel.addEventListener('change', () => { filterStatus = statusSel.value; loadList(); });
  filterWrap.appendChild(el('strong', { text: 'Question Bank' }));
  filterWrap.appendChild(statusSel);

  const renderEditor = () => {
    clear(editorWrap);
    const q = editing || {};
    const oe = q.options_en || ['', '', '', ''];
    const on = q.options_ne || ['', '', '', ''];
    const statusBox = el('div');
    const form = el('form', { className: 'form-grid' }, [
      el('h2', { className: 'card-title', text: q.id ? `Edit Question #${q.id}` : 'Add Bilingual Likhit MCQ' }),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'License Category' }), el('select', { name: 'category_scope' }, [
          el('option', { value: 'ALL', text: 'All Categories (A/K & B)', selected: (q.category_scope || 'ALL') === 'ALL' }),
          el('option', { value: 'A_K', text: 'Category A/K Only (2-Wheeler)', selected: q.category_scope === 'A_K' }),
          el('option', { value: 'B', text: 'Category B Only (Car/Jeep)', selected: q.category_scope === 'B' }),
        ])]),
        el('div', { className: 'field' }, [el('label', { text: 'Syllabus Topic' }), el('select', { name: 'topic' }, topics.map(([v, lbl]) => el('option', { value: v, text: lbl, selected: q.topic === v })))]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Road Sign SVG (optional)' }), el('select', { name: 'sign_code' }, signCodes.map((sc) => el('option', { value: sc, text: sc || '(None)', selected: (q.sign_code || '') === sc })))]),
        el('div', { className: 'field' }, [el('label', { text: 'Correct Option' }), el('select', { name: 'correct_index' }, [0, 1, 2, 3].map((i) => el('option', { value: String(i), text: `Option ${['A', 'B', 'C', 'D'][i]}`, selected: Number(q.correct_index || 0) === i })))]),
      ]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Difficulty' }), el('select', { name: 'difficulty' }, [
          el('option', { value: 'easy', text: 'Easy', selected: q.difficulty === 'easy' }),
          el('option', { value: 'medium', text: 'Medium', selected: (q.difficulty || 'medium') === 'medium' }),
          el('option', { value: 'hard', text: 'Hard', selected: q.difficulty === 'hard' }),
        ])]),
        el('div', { className: 'field' }, [el('label', { text: 'Verification Status' }), el('select', { name: 'verification_status' }, [
          el('option', { value: 'verified', text: 'Verified (Shown in Exams)', selected: (q.verification_status || 'verified') === 'verified' }),
          el('option', { value: 'pending_review', text: 'Pending Review (Hidden)', selected: q.verification_status === 'pending_review' }),
        ])]),
      ]),
      el('div', { className: 'field' }, [el('label', { text: 'Source Citation (PDF page / DoTM reference)' }), el('input', { name: 'source_ref', value: q.source_ref || 'DoTM Nepal Official PDF Bank' })]),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Question (English)' }), el('textarea', { name: 'question_en', required: true }, [q.question_en || ''])]),
        el('div', { className: 'field' }, [el('label', { text: 'प्रश्न (नेपाली)' }), el('textarea', { name: 'question_ne' }, [q.question_ne || ''])]),
      ]),
      ...[0, 1, 2, 3].map((i) => el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: `Option ${['A', 'B', 'C', 'D'][i]} (EN)` }), el('input', { name: `opt_en_${i}`, required: true, value: oe[i] || '' })]),
        el('div', { className: 'field' }, [el('label', { text: `विकल्प ${['क', 'ख', 'ग', 'घ'][i]} (NE)` }), el('input', { name: `opt_ne_${i}`, value: on[i] || '' })]),
      ])),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Explanation (EN)' }), el('input', { name: 'explanation_en', value: q.explanation_en || '' })]),
        el('div', { className: 'field' }, [el('label', { text: 'व्याख्या (NE)' }), el('input', { name: 'explanation_ne', value: q.explanation_ne || '' })]),
      ]),
      el('label', { style: 'display:flex;align-items:center;gap:0.5rem;font-size:0.9rem;font-weight:600;' }, [
        el('input', { type: 'checkbox', name: 'is_active', checked: q.id ? Boolean(q.is_active) : true }),
        el('span', { text: 'Active in random mock exams' }),
      ]),
      statusBox,
      el('div', { className: 'flex-row' }, [
        el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: q.id ? 'Update Question' : 'Add Question' }),
        q.id ? el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Cancel Edit', onClick: () => { editing = null; renderEditor(); } }) : null,
      ]),
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clear(statusBox);
      const fd = new FormData(form);
      const payload = {
        category_scope: String(fd.get('category_scope') || 'ALL'),
        topic: String(fd.get('topic') || 'driving_knowledge'),
        sign_code: String(fd.get('sign_code') || ''),
        difficulty: String(fd.get('difficulty') || 'medium'),
        verification_status: String(fd.get('verification_status') || 'verified'),
        source_ref: String(fd.get('source_ref') || '').trim(),
        correct_index: Number(fd.get('correct_index') || 0),
        question_en: String(fd.get('question_en') || '').trim(),
        question_ne: String(fd.get('question_ne') || '').trim(),
        options_en: [0, 1, 2, 3].map((i) => String(fd.get(`opt_en_${i}`) || '').trim()),
        options_ne: [0, 1, 2, 3].map((i) => String(fd.get(`opt_ne_${i}`) || '').trim()),
        explanation_en: String(fd.get('explanation_en') || '').trim(),
        explanation_ne: String(fd.get('explanation_ne') || '').trim(),
        is_active: Boolean(form.querySelector('input[name="is_active"]')?.checked),
      };
      try {
        if (q.id) await api.put(`/api/v1/admin/likhit/${q.id}`, payload);
        else await api.post('/api/v1/admin/likhit', payload);
        editing = null;
        renderEditor();
        loadList();
      } catch (err) {
        statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
      }
    });
    editorWrap.appendChild(form);
  };

  const loadList = async () => {
    clear(listWrap);
    try {
      const qs = filterStatus !== 'all' ? `?verification_status=${encodeURIComponent(filterStatus)}` : '';
      const res = await api.get(`/api/v1/admin/likhit${qs}`);
      const rows = res.data || [];
      listWrap.appendChild(
        el('div', { className: 'table-wrap' }, [
          el('table', {}, [
            el('thead', {}, [el('tr', {}, ['Question (EN / NE)', 'Topic / Diff', 'Status', 'Active', 'Actions'].map((h) => el('th', { text: h })))]),
            el('tbody', {}, rows.map((r) => el('tr', {}, [
              el('td', {}, [
                el('strong', { text: r.question_en }),
                el('div', { className: 'field-help', text: r.question_ne || '—' }),
                r.source_ref ? el('div', { className: 'field-help', text: `Source: ${r.source_ref}` }) : null,
              ]),
              el('td', { text: `${r.topic.replace('_', ' ')} · ${r.difficulty || 'medium'} (${r.category_scope})` }),
              el('td', {}, [el('span', {
                className: r.verification_status === 'pending_review' ? 'badge-pending' : 'badge-verified',
                text: r.verification_status || 'verified',
              })]),
              el('td', { text: r.is_active ? 'Yes' : 'No' }),
              el('td', {}, [
                el('div', { className: 'flex-row' }, [
                  el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: 'Edit', onClick: () => { editing = r; renderEditor(); window.scrollTo(0, 0); } }),
                  el('button', { type: 'button', className: 'btn btn-ghost btn-sm', style: 'color:var(--danger);', text: 'Delete', onClick: async () => {
                    await api.del(`/api/v1/admin/likhit/${r.id}`);
                    loadList();
                  } }),
                ]),
              ]),
            ]))),
          ]),
        ])
      );
    } catch (err) {
      listWrap.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
    }
  };
  renderEditor();
  loadList();
}

async function loadLikhitRulesAdmin(host) {
  host.appendChild(el('h1', { className: 'section-title mb-2', text: 'Likhit Exam Rules & Categories' }));
  try {
    const [rulesRes, catsRes] = await Promise.all([
      api.get('/api/v1/admin/likhit/rules'),
      api.get('/api/v1/admin/likhit/categories'),
    ]);

    host.appendChild(el('h2', { className: 'card-title mb-1', text: 'Database-Driven Exam Blueprints (Official DoTM Page 67)' }));
    for (const rule of rulesRes.data || []) {
      const distObj = rule.distribution || (rule.distribution_json ? JSON.parse(rule.distribution_json) : {});
      const distTa = el('textarea', { className: 'mono', style: 'min-height:92px;font-size:0.8rem;' }, [JSON.stringify(distObj, null, 2)]);
      const msg = el('span', { className: 'field-help' });
      const rForm = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.2rem;' }, [
        el('strong', { text: `Category Code: ${rule.category_code}` }),
        el('div', { className: 'form-grid form-grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Question Count' }), el('input', { name: 'question_count', type: 'number', value: rule.question_count })]),
          el('div', { className: 'field' }, [el('label', { text: 'Marks Per Question' }), el('input', { name: 'marks_per_question', type: 'number', value: rule.marks_per_question })]),
          el('div', { className: 'field' }, [el('label', { text: 'Pass Mark' }), el('input', { name: 'pass_mark', type: 'number', value: rule.pass_mark })]),
          el('div', { className: 'field' }, [el('label', { text: 'Time Limit (seconds)' }), el('input', { name: 'time_limit_sec', type: 'number', value: rule.time_limit_sec })]),
        ]),
        el('div', { className: 'field' }, [el('label', { text: 'Topic Distribution JSON' }), distTa]),
        el('div', { className: 'form-grid form-grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Source Note (EN)' }), el('input', { name: 'source_note_en', value: rule.source_note_en || '' })]),
          el('div', { className: 'field' }, [el('label', { text: 'Source Note (NE)' }), el('input', { name: 'source_note_ne', value: rule.source_note_ne || '' })]),
        ]),
        el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Save Exam Rule' }), msg]),
      ]);
      rForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(rForm);
        try {
          await api.put('/api/v1/admin/likhit/rules', {
            category_code: rule.category_code,
            question_count: Number(fd.get('question_count')),
            marks_per_question: Number(fd.get('marks_per_question')),
            pass_mark: Number(fd.get('pass_mark')),
            time_limit_sec: Number(fd.get('time_limit_sec')),
            distribution: JSON.parse(distTa.value),
            source_note_en: String(fd.get('source_note_en') || '').trim(),
            source_note_ne: String(fd.get('source_note_ne') || '').trim(),
          });
          msg.textContent = 'Exam rule saved.';
        } catch (err) { msg.textContent = err.message; }
      });
      host.appendChild(rForm);
    }

    // Categories manager
    const catMsg = el('span', { className: 'field-help' });
    const catForm = el('form', { className: 'card mb-2 form-grid', style: 'padding:1.2rem;' }, [
      el('h2', { className: 'card-title', text: 'Add / Update Likhit License Category' }),
      el('div', { className: 'form-grid form-grid-2' }, [
        el('div', { className: 'field' }, [el('label', { text: 'Code (e.g. C, F, G)' }), el('input', { name: 'code', required: true, placeholder: 'G' })]),
        el('div', { className: 'field' }, [el('label', { text: 'Sort Order' }), el('input', { name: 'sort_order', type: 'number', value: 10 })]),
        el('div', { className: 'field' }, [el('label', { text: 'Name (EN)' }), el('input', { name: 'name_en', required: true })]),
        el('div', { className: 'field' }, [el('label', { text: 'Name (NE)' }), el('input', { name: 'name_ne' })]),
        el('div', { className: 'field' }, [el('label', { text: 'Vehicles (EN)' }), el('input', { name: 'vehicles_en' })]),
        el('div', { className: 'field' }, [el('label', { text: 'Vehicles (NE)' }), el('input', { name: 'vehicles_ne' })]),
      ]),
      el('label', { style: 'display:flex;align-items:center;gap:0.5rem;font-size:0.9rem;' }, [
        el('input', { type: 'checkbox', name: 'is_active', checked: true }),
        el('span', { text: 'Active on public Likhit dashboard' }),
      ]),
      el('div', { className: 'flex-row' }, [el('button', { type: 'submit', className: 'btn btn-secondary btn-sm', text: 'Save Category' }), catMsg]),
    ]);
    catForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(catForm);
      try {
        await api.post('/api/v1/admin/likhit/categories', {
          code: String(fd.get('code') || '').trim().toUpperCase(),
          name_en: String(fd.get('name_en') || '').trim(),
          name_ne: String(fd.get('name_ne') || '').trim(),
          vehicles_en: String(fd.get('vehicles_en') || '').trim(),
          vehicles_ne: String(fd.get('vehicles_ne') || '').trim(),
          sort_order: Number(fd.get('sort_order') || 10),
          is_active: Boolean(catForm.querySelector('input[name="is_active"]')?.checked),
        });
        catMsg.textContent = 'Category saved.';
        activeTab = 'likhit_rules';
        renderShell();
      } catch (err) { catMsg.textContent = err.message; }
    });
    host.appendChild(catForm);

    host.appendChild(el('div', { className: 'table-wrap' }, [
      el('table', {}, [
        el('thead', {}, [el('tr', {}, ['Code', 'Name (EN / NE)', 'Vehicles', 'Active'].map((h) => el('th', { text: h })))]),
        el('tbody', {}, (catsRes.data || []).map((c) => el('tr', {}, [
          el('td', { className: 'mono', text: c.code }),
          el('td', {}, [el('strong', { text: c.name_en }), el('div', { className: 'field-help', text: c.name_ne || '—' })]),
          el('td', { text: c.vehicles_en || '—' }),
          el('td', { text: c.is_active ? 'Yes' : 'No' }),
        ]))),
      ]),
    ]));
  } catch (err) {
    host.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
  }
}

(async () => {
  await bootstrapPage('admin');
  try {
    const res = await api.get('/api/v1/auth/status');
    needsSetup = Boolean(res.data.needsSetup);
    currentUser = res.data.user || null;
  } catch {
    needsSetup = false;
  }
  if (currentUser) renderShell();
  else renderAuthScreen();
  onLangChange(() => {
    if (getLang() && currentUser) renderShell();
  });
})();
