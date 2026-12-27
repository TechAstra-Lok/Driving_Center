// Exam-Type-Only Likhit Practice System — NEPAL LIKHIT EXAM PREPARATION
// Driven dynamically by /api/v1/likhit/meta (zero hardcoded count/pass/duration).
// Supports: Mock Exam, Topic Practice, Random Exam, Incorrect Answer Practice,
// Previous Results, Exam History, Performance Stats, Nepali Numerals & Offline Queue Sync.

import { api } from '../api.js';
import { clear, el } from '../dom.js';
import { getLang, onLangChange, t } from '../i18n.js';
import { bootstrapPage } from '../layout.js';
import { createRoadSignSvg } from '../road-signs.js';

const HISTORY_KEY = 'nip_likhit_history_v2';
const MISSED_KEY = 'nip_likhit_missed_v2';
const BANK_CACHE_KEY = 'nip_likhit_bank_cache_v2';
const META_CACHE_KEY = 'nip_likhit_meta_cache_v2';
const SYNC_QUEUE_KEY = 'nip_likhit_sync_queue_v2';
const NE_NUM_KEY = 'nip_likhit_ne_numerals';

const TOPICS = [
  ['driving_knowledge', 'Driving Knowledge', 'सवारी ज्ञान'],
  ['traffic_signs', 'Traffic Signs (SVG)', 'यातायात चिन्ह'],
  ['vehicle_rules', 'Vehicle Act & Rules', 'ऐन र नियम'],
  ['technical', 'Technical / Mechanical', 'प्राविधिक ज्ञान'],
  ['accident_safety', 'Accident & First Aid', 'दुर्घटना सचेतना'],
  ['environment', 'Environment & Pollution', 'वातावरण र प्रदूषण'],
];

const topicLabel = (key, lang) => {
  const f = TOPICS.find(([k]) => k === key);
  return f ? (lang === 'ne' ? f[2] : f[1]) : key.replace(/_/g, ' ');
};

const NE_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
let useNeNumerals = localStorage.getItem(NE_NUM_KEY) === '1';

function fmtNum(val) {
  const s = String(val);
  if (getLang() === 'ne' && useNeNumerals) {
    return s.replace(/[0-9]/g, (d) => NE_DIGITS[Number(d)]);
  }
  return s;
}

function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return fmtNum(`${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`);
}

function makeUuid() {
  if (crypto && crypto.randomUUID) return crypto.randomUUID();
  return `att-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// Local storage helpers
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

let serverMeta = readJson(META_CACHE_KEY, {
  categories: [
    { code: 'ALL', name_en: 'All Categories (Combined)', name_ne: 'सबै वर्ग (संयुक्त)' },
    { code: 'A_K', name_en: 'Category A/K (2-Wheeler)', name_ne: 'वर्ग A/K (दुईपाङ्ग्रे)' },
    { code: 'B', name_en: 'Category B (Car/Jeep)', name_ne: 'वर्ग B (कार/जिप)' },
  ],
  rules: {},
  topic_counts: {},
  total_verified: 0,
});

// UI State
let view = 'dashboard'; // 'dashboard' | 'topic_pick' | 'history' | 'stats' | 'exam' | 'result'
let category = 'ALL';
let examMode = 'mock'; // 'mock' | 'topic' | 'random' | 'incorrect'
let topicFilter = 'driving_knowledge';
let randomCount = 15;

let questions = [];
let examMeta = { marks_per_question: 4, pass_mark: 60, time_limit_sec: 1800, total_marks: 100 };
let answers = {};
let flagged = new Set();
let currentIdx = 0;
let remainingSec = 1800;
let startTimeMs = 0;
let timerId = null;
let lastAttempt = null;
let reviewFilter = 'all';
let loadError = '';
let loading = false;
let pendingConfirm = null;
let isOffline = !navigator.onLine;
let cachedBankCount = (readJson(BANK_CACHE_KEY, []) || []).length;

function getActiveRule(catCode = category) {
  return (serverMeta.rules && (serverMeta.rules[catCode] || serverMeta.rules.ALL)) || {
    question_count: 25,
    marks_per_question: 4,
    pass_mark: 60,
    time_limit_sec: 1800,
    distribution: { driving_knowledge: 6, vehicle_rules: 5, technical: 3, environment: 2, accident_safety: 3, traffic_signs: 6 },
    source_note_en: 'Aligned with official Nepal DoTM PDF blueprint.',
    source_note_ne: 'आधिकारिक यातायात व्यवस्था विभाग पाठ्यक्रम अनुसार।',
  };
}

function getHistory() { return readJson(HISTORY_KEY, []); }
function getMissedMap() { return readJson(MISSED_KEY, {}); } // { qid: missCount }

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    remainingSec -= 1;
    const node = document.getElementById('likhit-timer');
    if (node) {
      node.textContent = formatTimer(remainingSec);
      node.className = `likhit-timer tabular${remainingSec <= 120 ? ' urgent' : ''}`;
    }
    if (remainingSec <= 0) {
      stopTimer();
      finishExam(true);
    }
  }, 1000);
}

async function cacheBankForOffline() {
  try {
    const [metaRes, bankRes] = await Promise.all([
      api.get('/api/v1/likhit/meta'),
      api.get('/api/v1/likhit/questions?mode=bank&count=150'),
    ]);
    if (metaRes?.data) {
      serverMeta = metaRes.data;
      writeJson(META_CACHE_KEY, serverMeta);
    }
    if (bankRes?.data?.length) {
      writeJson(BANK_CACHE_KEY, bankRes.data);
      cachedBankCount = bankRes.data.length;
    }
  } catch {
    // stay on cached copy if offline
  }
}

async function flushSyncQueue() {
  if (!navigator.onLine) return;
  const q = readJson(SYNC_QUEUE_KEY, []);
  if (!q.length) return;
  const remaining = [];
  for (const item of q) {
    try {
      await api.post('/api/v1/likhit/attempts', item);
    } catch {
      remaining.push(item);
    }
  }
  writeJson(SYNC_QUEUE_KEY, remaining);
}

function buildOfflineSelection(mode, count, topic, missedIds) {
  const bank = readJson(BANK_CACHE_KEY, []);
  if (!bank.length) return [];
  let pool = bank.filter((q) => {
    if (mode === 'incorrect') return missedIds.includes(q.id);
    if (category !== 'ALL' && q.category_scope !== 'ALL' && q.category_scope !== category) return false;
    if (mode === 'topic' && topic && q.topic !== topic) return false;
    return true;
  });
  pool = [...pool].sort(() => Math.random() - 0.5);
  return pool.slice(0, count);
}

async function startExam(mode, opts = {}) {
  examMode = mode;
  loading = true;
  loadError = '';
  render();

  const rule = getActiveRule(category);
  const missedMap = getMissedMap();
  const missedIds = Object.keys(missedMap).map(Number).filter((n) => n > 0);
  let targetCount = Number(rule.question_count) || 25;
  if (mode === 'random') targetCount = opts.count || randomCount;
  if (mode === 'topic') targetCount = Math.min(25, Number(opts.count || 15));
  if (mode === 'incorrect') targetCount = missedIds.length;

  if (mode === 'incorrect' && !missedIds.length) {
    loading = false;
    loadError = getLang() === 'ne' ? 'अहिले दोहोर्याउनका लागि कुनै गलत उत्तर रेकर्ड गरिएको छैन।' : 'No missed questions saved yet. Complete a mock exam first!';
    render();
    return;
  }

  let loaded = null;
  let loadedMeta = null;

  try {
    const qs = new URLSearchParams({ category, mode, count: String(targetCount) });
    if (mode === 'topic' && opts.topic) {
      topicFilter = opts.topic;
      qs.set('topic', topicFilter);
    }
    if (mode === 'incorrect') {
      qs.set('ids', missedIds.slice(0, 60).join(','));
    }
    const res = await api.get(`/api/v1/likhit/questions?${qs.toString()}`);
    if (res?.data?.length) {
      loaded = res.data;
      loadedMeta = res.meta;
    }
  } catch {
    isOffline = true;
    loaded = buildOfflineSelection(mode, targetCount, opts.topic || topicFilter, missedIds);
    const mpq = Number(rule.marks_per_question) || 4;
    const total = loaded.length * mpq;
    const ratio = (Number(rule.pass_mark) || 60) / Math.max(1, (Number(rule.question_count) || 25) * mpq);
    loadedMeta = {
      mode,
      marks_per_question: mpq,
      total_marks: total,
      pass_mark: Math.max(mpq, Math.round(total * ratio)),
      time_limit_sec: mode === 'mock' ? Number(rule.time_limit_sec) || 1800 : Math.max(300, loaded.length * 60),
    };
  }

  if (!loaded || !loaded.length) {
    loading = false;
    loadError = getLang() === 'ne' ? 'यस छनोटका लागि प्रमाणित प्रश्न उपलब्ध छैन।' : 'No verified questions available for this selection.';
    render();
    return;
  }

  questions = loaded;
  examMeta = loadedMeta;
  answers = {};
  flagged = new Set();
  currentIdx = 0;
  remainingSec = examMeta.time_limit_sec;
  startTimeMs = Date.now();
  reviewFilter = 'all';
  pendingConfirm = null;
  view = 'exam';
  loading = false;
  render();
  startTimer();
}

async function finishExam(autoSubmitted = false) {
  stopTimer();
  const durationSec = Math.round((Date.now() - startTimeMs) / 100) / 10;
  let correct = 0;
  let skipped = 0;
  const wrongIds = [];
  const byTopic = {};
  const missedMap = getMissedMap();

  questions.forEach((q, idx) => {
    const picked = answers[idx];
    const tKey = q.topic;
    if (!byTopic[tKey]) byTopic[tKey] = { total: 0, correct: 0 };
    byTopic[tKey].total += 1;
    if (picked === undefined) {
      skipped += 1;
    } else if (picked === q.correct_index) {
      correct += 1;
      byTopic[tKey].correct += 1;
      if (examMode === 'incorrect' && missedMap[q.id]) {
        delete missedMap[q.id];
      }
    } else {
      wrongIds.push(q.id);
      missedMap[q.id] = (missedMap[q.id] || 0) + 1;
    }
  });
  writeJson(MISSED_KEY, missedMap);

  const mpq = Number(examMeta.marks_per_question) || 4;
  const totalMarks = questions.length * mpq;
  const score = correct * mpq;
  const passMark = Number(examMeta.pass_mark) || Math.round(totalMarks * 0.6);
  const passed = score >= passMark;
  const clientUuid = makeUuid();

  lastAttempt = {
    clientUuid,
    mode: examMode,
    topic: examMode === 'topic' ? topicFilter : 'all',
    category,
    questionCount: questions.length,
    correct,
    wrong: wrongIds.length,
    skipped,
    score,
    totalMarks,
    passMark,
    passed,
    durationSec,
    autoSubmitted,
    byTopic,
    dateIso: new Date().toISOString().slice(0, 10),
    bsLabel: '',
    wrongIds,
  };

  const payload = {
    client_uuid: clientUuid,
    category_scope: category,
    mode: examMode,
    topic: lastAttempt.topic,
    question_count: questions.length,
    correct_count: correct,
    duration_sec: durationSec,
    wrong_ids: wrongIds,
  };

  try {
    const res = await api.post('/api/v1/likhit/attempts', payload);
    if (res?.data?.completed_bs_en) lastAttempt.bsLabel = res.data.completed_bs_en;
  } catch {
    const q = readJson(SYNC_QUEUE_KEY, []);
    q.push(payload);
    writeJson(SYNC_QUEUE_KEY, q.slice(-20));
  }

  const entry = {
    clientUuid,
    date: lastAttempt.bsLabel || lastAttempt.dateIso,
    category,
    mode: examMode,
    topic: lastAttempt.topic,
    score,
    totalMarks,
    passMark,
    correct,
    wrong: wrongIds.length,
    skipped,
    passed,
    durationSec,
    count: questions.length,
    byTopic,
  };
  writeJson(HISTORY_KEY, [entry, ...getHistory()].slice(0, 50));

  view = 'result';
  render();
  window.scrollTo(0, 0);
}

function renderTopControls(isNe) {
  return el('div', { className: 'flex-row', style: 'justify-content:space-between;margin-bottom:1rem;' }, [
    el('div', { className: 'flex-row' }, [
      el('span', {
        className: `offline-pill${isOffline ? ' offline' : ''}`,
        text: isOffline
          ? (isNe ? `अफलाइन मोड · ${fmtNum(cachedBankCount)} प्रश्न सुरक्षित` : `Offline Mode · ${cachedBankCount} Qs cached`)
          : (isNe ? `अनलाइन · ${fmtNum(serverMeta.total_verified || cachedBankCount)} प्रमाणित प्रश्न` : `Online · ${serverMeta.total_verified || cachedBankCount} verified Qs`),
      }),
    ]),
    el('div', { className: 'flex-row' }, [
      isNe ? el('button', {
        type: 'button',
        className: `btn btn-sm ${useNeNumerals ? 'btn-blue' : 'btn-ghost'}`,
        text: useNeNumerals ? 'अंक: नेपाली (१२३)' : 'अंक: English (123)',
        onClick: () => {
          useNeNumerals = !useNeNumerals;
          localStorage.setItem(NE_NUM_KEY, useNeNumerals ? '1' : '0');
          render();
        },
      }) : null,
      view !== 'dashboard' ? el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        text: isNe ? '← ड्यासबोर्ड' : '← Dashboard',
        onClick: () => { stopTimer(); view = 'dashboard'; render(); },
      }) : null,
    ]),
  ]);
}

function renderDashboard(root) {
  const lang = getLang();
  const isNe = lang === 'ne';
  const rule = getActiveRule(category);
  const hist = getHistory();
  const missedCount = Object.keys(getMissedMap()).length;
  const dist = rule.distribution || {};
  const qCount = Number(rule.question_count) || 25;
  const mpq = Number(rule.marks_per_question) || 4;
  const totalMarks = qCount * mpq;
  const passMark = Number(rule.pass_mark) || 60;
  const timeMin = Math.round((Number(rule.time_limit_sec) || 1800) / 60);

  root.appendChild(renderTopControls(isNe));

  root.appendChild(
    el('div', { className: 'mb-2' }, [
      el('p', { className: 'section-kicker', text: isNe ? 'परीक्षा-प्रकार अभ्यास मात्र' : 'EXAM-TYPE PRACTICE ONLY' }),
      el('h1', { className: 'section-title', text: isNe ? 'नेपाल सवारी चालक अनुमतिपत्र लिखित परीक्षा तयारी' : 'NEPAL LIKHIT EXAM PREPARATION' }),
      el('p', {
        className: 'section-subtitle',
        text: isNe
          ? `वर्ग छान्नुहोस् र समयबद्ध अभ्यास सुरु गर्नुहोस्। आधिकारिक नियम: ${fmtNum(qCount)} प्रश्न × ${fmtNum(mpq)} अंक = ${fmtNum(totalMarks)}, उत्तीर्णांक ${fmtNum(passMark)}, समय ${fmtNum(timeMin)} मिनेट। यो अभ्यास मात्र हो, आधिकारिक सरकारी परीक्षा होइन।`
          : `Practice directly in exam format: ${qCount} MCQs × ${mpq} marks = ${totalMarks} total, pass mark ${passMark}, ${timeMin} min timer. Practice tool only — distinct from official Nepal DoTM examinations.`,
      }),
    ])
  );

  // Category selector bar
  root.appendChild(
    el('div', { className: 'card mb-2', style: 'padding:1rem 1.25rem;' }, [
      el('div', { className: 'flex-row', style: 'justify-content:space-between;' }, [
        el('div', {}, [
          el('div', { className: 'fact-label', text: isNe ? 'सवारी वर्ग छान्नुहोस्' : 'Select License Category' }),
          el('div', { className: 'choice-row mt-1' }, (serverMeta.categories || []).map((cat) =>
            el('button', {
              type: 'button',
              className: `choice-btn${category === cat.code ? ' active' : ''}`,
              text: isNe ? (cat.name_ne || cat.name_en) : cat.name_en,
              onClick: () => { category = cat.code; render(); },
            })
          )),
        ]),
        el('a', { href: '/simulator/', className: 'btn btn-blue btn-sm', text: isNe ? '३डी ट्रायल सिमुलेटर →' : '3D Trial Simulator →' }),
      ]),
    ])
  );

  if (loadError) {
    root.appendChild(el('div', { className: 'alert alert-warn mb-2', text: loadError }));
  }

  // 7 Required Dashboard Actions
  root.appendChild(
    el('div', { className: 'likhit-dash-grid' }, [
      el('button', { type: 'button', className: 'likhit-mode-card accent', disabled: loading, onClick: () => startExam('mock') }, [
        el('strong', { text: isNe ? '१. मक परीक्षा सुरु गर्नुहोस्' : '1. Start Mock Exam' }),
        el('span', { text: isNe ? `${fmtNum(qCount)} प्रश्न · ${fmtNum(timeMin)} मिनेट · ${fmtNum(totalMarks)} पूर्णांक` : `${qCount} Qs · ${timeMin} min · ${totalMarks} marks` }),
      ]),
      el('button', { type: 'button', className: 'likhit-mode-card', onClick: () => { loadError = ''; view = 'topic_pick'; render(); } }, [
        el('strong', { text: isNe ? '२. विषयगत अभ्यास' : '2. Category-wise Practice' }),
        el('span', { text: isNe ? 'सवारी ज्ञान, चिन्ह, ऐन, प्राविधिक, दुर्घटना र वातावरण।' : 'Drill by Driving, Signs, Rules, Technical, Safety & Environment.' }),
      ]),
      el('button', { type: 'button', className: 'likhit-mode-card saffron', disabled: loading, onClick: () => startExam('random', { count: randomCount }) }, [
        el('strong', { text: isNe ? '३. अनियमित प्रश्न परीक्षा' : '3. Random Question Exam' }),
        el('span', { text: isNe ? `मिश्रित ${fmtNum(randomCount)} प्रश्नको द्रुत अभ्यास।` : `Quick shuffled set of ${randomCount} questions.` }),
      ]),
      el('button', { type: 'button', className: 'likhit-mode-card accent', disabled: loading, onClick: () => startExam('incorrect') }, [
        el('strong', { text: isNe ? '४. गलत उत्तर अभ्यास' : '4. Incorrect Answer Practice' }),
        el('span', { text: isNe ? `पहिले गलत भएका ${fmtNum(missedCount)} प्रश्न दोहोर्याउनुहोस्।` : `Retry ${missedCount} previously missed question(s).` }),
      ]),
      el('button', { type: 'button', className: 'likhit-mode-card', onClick: () => {
        if (lastAttempt) { view = 'result'; render(); }
        else { view = 'history'; render(); }
      } }, [
        el('strong', { text: isNe ? '५. अघिल्लो नतिजा हेर्नुहोस्' : '5. Previous Exam Results' }),
        el('span', { text: hist.length ? (isNe ? `पछिल्लो: ${fmtNum(hist[0].score)}/${fmtNum(hist[0].totalMarks)}` : `Latest: ${hist[0].score}/${hist[0].totalMarks} (${hist[0].passed ? 'PASS' : 'RETRY'})`) : (isNe ? 'अझै कुनै नतिजा छैन' : 'No result yet') }),
      ]),
      el('button', { type: 'button', className: 'likhit-mode-card', onClick: () => { view = 'history'; render(); } }, [
        el('strong', { text: isNe ? '६. परीक्षा इतिहास' : '6. Examination History' }),
        el('span', { text: isNe ? `कुल ${fmtNum(hist.length)} प्रयासहरू सुरक्षित।` : `${hist.length} saved practice attempt(s).` }),
      ]),
      el('button', { type: 'button', className: 'likhit-mode-card saffron', onClick: () => { view = 'stats'; render(); } }, [
        el('strong', { text: isNe ? '७. प्रदर्शन तथ्याङ्क' : '7. Performance Statistics' }),
        el('span', { text: isNe ? 'उत्कृष्ट स्कोर, उत्तीर्ण प्रतिशत र विषयगत शुद्धता।' : 'Best score, pass rate, topic accuracy & weak areas.' }),
      ]),
    ])
  );

  // Blueprint card (fetched from backend rules)
  root.appendChild(
    el('div', { className: 'likhit-setup-grid' }, [
      el('div', { className: 'card', style: 'padding:1.35rem;' }, [
        el('div', { className: 'section-kicker', text: isNe ? 'आधिकारिक अंक वितरण' : 'Official Exam Blueprint (Admin Configurable)' }),
        el('div', { className: 'likhit-dist-list' }, TOPICS.map(([tk]) =>
          el('div', { className: 'likhit-dist-row' }, [
            el('span', { text: `${topicLabel(tk, lang)} (${fmtNum(serverMeta.topic_counts?.[tk] || 0)} ${isNe ? 'उपलब्ध' : 'in bank'})` }),
            el('strong', { className: 'tabular', text: fmtNum(dist[tk] ?? 0) }),
          ])
        )),
        el('p', { className: 'field-help mt-2', text: isNe ? rule.source_note_ne : rule.source_note_en }),
      ]),
      el('div', { className: 'card', style: 'padding:1.35rem;' }, [
        el('div', { className: 'section-kicker', text: isNe ? 'अनियमित सेट आकार' : 'Random Practice Size' }),
        el('div', { className: 'choice-row mt-1' }, [10, 15, 20, 25].map((cnt) =>
          el('button', {
            type: 'button',
            className: `choice-btn${randomCount === cnt ? ' active' : ''}`,
            text: `${fmtNum(cnt)} Qs`,
            onClick: () => { randomCount = cnt; render(); },
          })
        )),
        el('p', {
          className: 'field-help mt-2',
          text: isNe
            ? 'अफलाइन प्रयोगको लागि प्रकाशित र प्रमाणित प्रश्न बैंक तपाईंको डिभाइसमा सुरक्षित गरिएको छ। अनलाइन हुँदा प्रयासहरू स्वतः सिंक हुन्छन्।'
            : 'The published verified question bank is cached locally for offline practice. Attempts sync automatically with duplicate protection when online.',
        }),
      ]),
    ])
  );
}

function renderTopicPicker(root) {
  const lang = getLang();
  const isNe = lang === 'ne';
  root.appendChild(renderTopControls(isNe));
  root.appendChild(el('h2', { className: 'section-title mb-2', text: isNe ? 'विषय अनुसार अभ्यास छान्नुहोस्' : 'Choose a Syllabus Topic' }));
  root.appendChild(
    el('div', { className: 'likhit-dash-grid' }, TOPICS.map(([tk, enL, neL]) =>
      el('button', {
        type: 'button',
        className: 'likhit-mode-card',
        onClick: () => startExam('topic', { topic: tk, count: 15 }),
      }, [
        el('strong', { text: isNe ? neL : enL }),
        el('span', { text: isNe ? `${fmtNum(serverMeta.topic_counts?.[tk] || 0)} प्रमाणित प्रश्न उपलब्ध` : `${serverMeta.topic_counts?.[tk] || 0} verified question(s) in bank` }),
      ])
    ))
  );
}

function renderHistory(root) {
  const isNe = getLang() === 'ne';
  const hist = getHistory();
  root.appendChild(renderTopControls(isNe));
  root.appendChild(el('h2', { className: 'section-title mb-2', text: isNe ? 'परीक्षा इतिहास' : 'Examination History' }));

  if (!hist.length) {
    root.appendChild(el('div', { className: 'empty-state', text: isNe ? 'अझै कुनै अभ्यास प्रयास रेकर्ड गरिएको छैन।' : 'No exam attempts saved yet.' }));
    return;
  }

  root.appendChild(
    el('div', { className: 'table-wrap' }, [
      el('table', {}, [
        el('thead', {}, [el('tr', {}, [
          el('th', { text: isNe ? 'मिति' : 'Date' }),
          el('th', { text: isNe ? 'मोड' : 'Mode' }),
          el('th', { text: isNe ? 'वर्ग' : 'Category' }),
          el('th', { text: isNe ? 'अंक' : 'Score' }),
          el('th', { text: isNe ? 'समय' : 'Time' }),
          el('th', { text: isNe ? 'नतिजा' : 'Result' }),
        ])]),
        el('tbody', {}, hist.map((r) => el('tr', {}, [
          el('td', { className: 'tabular', text: r.date }),
          el('td', { text: r.mode }),
          el('td', { text: (r.category || 'ALL').replace('_', '/') }),
          el('td', { className: 'tabular', text: `${fmtNum(r.score)} / ${fmtNum(r.totalMarks)}` }),
          el('td', { className: 'tabular', text: formatTimer(r.durationSec || 0) }),
          el('td', {
            style: `font-weight:700;color:${r.passed ? 'var(--success)' : 'var(--danger)'};`,
            text: r.passed ? (isNe ? 'उत्तीर्ण' : 'PASS') : (isNe ? 'पुनः प्रयास' : 'RETRY'),
          }),
        ]))),
      ]),
    ])
  );
}

function renderStats(root) {
  const lang = getLang();
  const isNe = lang === 'ne';
  const hist = getHistory();
  const missedMap = getMissedMap();
  root.appendChild(renderTopControls(isNe));
  root.appendChild(el('h2', { className: 'section-title mb-2', text: isNe ? 'प्रदर्शन तथ्याङ्क' : 'Performance Statistics' }));

  const total = hist.length;
  const best = total ? Math.max(...hist.map((h) => Math.round((h.score / Math.max(1, h.totalMarks)) * 100))) : 0;
  const latest = total ? Math.round((hist[0].score / Math.max(1, hist[0].totalMarks)) * 100) : 0;
  const passCount = hist.filter((h) => h.passed).length;
  const passRate = total ? Math.round((passCount / total) * 100) : 0;

  root.appendChild(
    el('div', { className: 'likhit-stats-strip' }, [
      el('div', { className: 'likhit-stat-box' }, [el('p', { className: 'lbl', text: isNe ? 'कुल प्रयास' : 'Total Attempts' }), el('p', { className: 'val', text: fmtNum(total) })]),
      el('div', { className: 'likhit-stat-box' }, [el('p', { className: 'lbl', text: isNe ? 'उत्कृष्ट स्कोर' : 'Best Score' }), el('p', { className: 'val', text: `${fmtNum(best)}%` })]),
      el('div', { className: 'likhit-stat-box' }, [el('p', { className: 'lbl', text: isNe ? 'पछिल्लो स्कोर' : 'Latest Score' }), el('p', { className: 'val', text: `${fmtNum(latest)}%` })]),
      el('div', { className: 'likhit-stat-box' }, [el('p', { className: 'lbl', text: isNe ? 'उत्तीर्ण दर' : 'Pass Rate' }), el('p', { className: 'val', text: `${fmtNum(passRate)}%` })]),
      el('div', { className: 'likhit-stat-box' }, [el('p', { className: 'lbl', text: isNe ? 'गलत प्रश्न सूची' : 'Missed Queue' }), el('p', { className: 'val', text: fmtNum(Object.keys(missedMap).length) })]),
    ])
  );

  // Aggregate topic performance
  const topicAgg = {};
  for (const h of hist) {
    if (!h.byTopic) continue;
    for (const [k, v] of Object.entries(h.byTopic)) {
      if (!topicAgg[k]) topicAgg[k] = { total: 0, correct: 0 };
      topicAgg[k].total += v.total || 0;
      topicAgg[k].correct += v.correct || 0;
    }
  }
  root.appendChild(
    el('div', { className: 'card', style: 'padding:1.35rem;' }, [
      el('div', { className: 'section-kicker mb-1', text: isNe ? 'विषयगत शुद्धता' : 'Cumulative Topic Accuracy' }),
      el('div', { className: 'likhit-topic-grid' }, TOPICS.map(([tk]) => {
        const st = topicAgg[tk] || { total: 0, correct: 0 };
        const pct = st.total ? Math.round((st.correct / st.total) * 100) : 0;
        return el('div', { className: 'likhit-topic-card' }, [
          el('div', { className: 'flex-row', style: 'justify-content:space-between;' }, [
            el('strong', { text: topicLabel(tk, lang) }),
            el('span', { className: 'tabular', text: `${fmtNum(st.correct)}/${fmtNum(st.total)} (${fmtNum(pct)}%)` }),
          ]),
          el('div', { className: 'likhit-bar-track' }, [
            el('div', { className: 'likhit-bar-fill', style: `width:${pct}%;` }),
          ]),
        ]);
      })),
    ])
  );
}

function renderExam(root) {
  const lang = getLang();
  const isNe = lang === 'ne';
  const q = questions[currentIdx];
  const opts = (isNe && q.options_ne && q.options_ne.filter(Boolean).length === 4) ? q.options_ne : q.options_en;
  const qText = (isNe && q.question_ne) ? q.question_ne : q.question_en;
  const optLetters = isNe ? ['क', 'ख', 'ग', 'घ'] : ['A', 'B', 'C', 'D'];
  const answeredCount = Object.keys(answers).length;
  const isFlagged = flagged.has(currentIdx);
  const signSvg = q.sign_code ? createRoadSignSvg(q.sign_code, 148) : null;
  const mpq = Number(examMeta.marks_per_question) || 4;

  root.appendChild(renderTopControls(isNe));

  root.appendChild(
    el('div', { className: 'likhit-topbar card' }, [
      el('div', {}, [
        el('strong', { text: isNe ? `प्रश्न ${fmtNum(currentIdx + 1)} / ${fmtNum(questions.length)}` : `Question ${currentIdx + 1} of ${questions.length}` }),
        el('span', { className: 'text-muted', text: ` · ${topicLabel(q.topic, lang)} · ${fmtNum(answeredCount)}/${fmtNum(questions.length)} ${isNe ? 'उत्तर दिइएको' : 'answered'}` }),
      ]),
      el('div', { className: 'flex-row' }, [
        el('span', { id: 'likhit-timer', className: `likhit-timer tabular${remainingSec <= 120 ? ' urgent' : ''}`, text: formatTimer(remainingSec) }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: isNe ? 'परीक्षा बुझाउनुहोस्' : 'Submit Exam',
          onClick: () => {
            if (questions.length - answeredCount === 0) finishExam(false);
            else { pendingConfirm = 'submit'; render(); }
          },
        }),
      ]),
    ])
  );

  if (pendingConfirm === 'submit') {
    const unanswered = questions.length - answeredCount;
    root.appendChild(
      el('div', { className: 'alert alert-warn likhit-inline-confirm', role: 'alertdialog' }, [
        el('span', { text: isNe ? `${fmtNum(unanswered)} प्रश्न बाँकी छन्। तैपनि बुझाउने?` : `${unanswered} question(s) are unanswered. Submit anyway?` }),
        el('div', { className: 'flex-row' }, [
          el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: isNe ? 'हो, बुझाउनुहोस्' : 'Yes, Submit', onClick: () => { pendingConfirm = null; finishExam(false); } }),
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: isNe ? 'फर्कनुहोस्' : 'Continue Exam', onClick: () => { pendingConfirm = null; render(); } }),
        ]),
      ])
    );
  } else if (pendingConfirm === 'exit') {
    root.appendChild(
      el('div', { className: 'alert alert-warn likhit-inline-confirm', role: 'alertdialog' }, [
        el('span', { text: isNe ? 'परीक्षा रद्द गरी बाहिर निस्कने?' : 'Leave this exam attempt? Current progress will be lost.' }),
        el('div', { className: 'flex-row' }, [
          el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: isNe ? 'हो, बाहिर निस्कनुहोस्' : 'Yes, Exit', onClick: () => { pendingConfirm = null; stopTimer(); view = 'dashboard'; render(); } }),
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', text: isNe ? 'रद्द गर्नुहोस्' : 'Stay in Exam', onClick: () => { pendingConfirm = null; render(); } }),
        ]),
      ])
    );
  }

  root.appendChild(
    el('div', { className: 'likhit-exam-layout mt-2' }, [
      el('div', { className: 'card likhit-q-card' }, [
        el('div', { className: 'flex-row', style: 'justify-content:space-between;margin-bottom:0.75rem;' }, [
          el('span', { className: 'meta-inline', text: `${fmtNum(mpq)} Marks · ${q.category_scope === 'ALL' ? 'A/K & B' : q.category_scope.replace('_', '/')} · ${q.difficulty || 'medium'}` }),
          el('button', {
            type: 'button',
            className: `btn btn-ghost btn-sm${isFlagged ? ' flag-active' : ''}`,
            text: isFlagged ? (isNe ? '★ चिन्ह लगाइएको' : '★ Flagged') : (isNe ? '☆ समीक्षाका लागि चिन्ह' : '☆ Flag for Review'),
            onClick: () => {
              if (flagged.has(currentIdx)) flagged.delete(currentIdx);
              else flagged.add(currentIdx);
              render();
            },
          }),
        ]),

        signSvg ? el('div', { className: 'likhit-sign-box' }, [signSvg]) : null,

        el('h2', { className: 'likhit-question-text', text: qText }),
        (!isNe && q.question_ne) ? el('p', { className: 'field-help mt-1', text: q.question_ne }) : null,

        el('div', { className: 'likhit-options mt-2', role: 'radiogroup', 'aria-label': 'Answer choices' }, opts.map((optText, i) => {
          const selected = answers[currentIdx] === i;
          return el('button', {
            type: 'button',
            role: 'radio',
            'aria-checked': selected ? 'true' : 'false',
            className: `likhit-option${selected ? ' selected' : ''}`,
            onClick: () => { answers[currentIdx] = i; render(); },
          }, [
            el('span', { className: 'likhit-opt-letter', text: optLetters[i] }),
            el('span', { className: 'likhit-opt-text', text: optText }),
          ]);
        })),

        el('div', { className: 'flex-row mt-3', style: 'justify-content:space-between;' }, [
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', disabled: currentIdx === 0, text: isNe ? '← अघिल्लो' : '← Previous', onClick: () => { if (currentIdx > 0) { currentIdx -= 1; render(); } } }),
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', disabled: answers[currentIdx] === undefined, text: isNe ? 'उत्तर हटाउनुहोस्' : 'Clear Answer', onClick: () => { delete answers[currentIdx]; render(); } }),
          currentIdx < questions.length - 1
            ? el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: isNe ? 'अर्को →' : 'Next →', onClick: () => { currentIdx += 1; render(); } })
            : el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: isNe ? 'परीक्षा समाप्त' : 'Finish Exam', onClick: () => finishExam(false) }),
        ]),
      ]),

      el('aside', { className: 'card', style: 'padding:1.25rem;align-self:start;' }, [
        el('div', { className: 'fact-label mb-1', text: isNe ? 'प्रश्न सूची' : 'Question Palette' }),
        el('div', { className: 'likhit-palette' }, questions.map((_, idx) => {
          let cls = 'pal-btn';
          if (idx === currentIdx) cls += ' current';
          if (answers[idx] !== undefined) cls += ' answered';
          if (flagged.has(idx)) cls += ' flagged';
          return el('button', { type: 'button', className: cls, text: fmtNum(idx + 1), onClick: () => { currentIdx = idx; render(); } });
        })),
        el('div', { className: 'field-help mt-2', style: 'display:flex;flex-direction:column;gap:0.25rem;' }, [
          el('span', { text: isNe ? '■ हरियो = उत्तर दिइएको' : '■ Green = Answered' }),
          el('span', { text: isNe ? '■ पहेँलो घेरा = समीक्षा चिन्ह' : '■ Amber border = Flagged' }),
          el('span', { text: isNe ? 'किबोर्ड: १–४ उत्तर, ←/→ प्रश्न' : 'Keys: 1–4 pick option, ←/→ move' }),
        ]),
        el('button', { type: 'button', className: 'btn btn-ghost btn-sm mt-2', style: 'width:100%;', text: isNe ? 'रद्द गरी बाहिर निस्कनुहोस्' : 'Exit Exam', onClick: () => { pendingConfirm = 'exit'; render(); } }),
      ]),
    ])
  );
}

function renderResult(root) {
  const lang = getLang();
  const isNe = lang === 'ne';
  const r = lastAttempt;
  if (!r) { view = 'dashboard'; render(); return; }

  const optLetters = isNe ? ['क', 'ख', 'ग', 'घ'] : ['A', 'B', 'C', 'D'];
  const mpq = Number(examMeta.marks_per_question) || 4;
  const filteredQs = questions.map((q, idx) => ({ q, idx, picked: answers[idx] }))
    .filter((item) => {
      if (reviewFilter === 'wrong') return item.picked !== undefined && item.picked !== item.q.correct_index;
      if (reviewFilter === 'skipped') return item.picked === undefined;
      return true;
    });

  root.appendChild(renderTopControls(isNe));

  root.appendChild(
    el('div', { className: `card likhit-result-banner ${r.passed ? 'pass' : 'fail'}` }, [
      el('div', {}, [
        el('p', { className: 'section-kicker', text: isNe ? (r.passed ? 'बधाई छ — अभ्यास परीक्षामा उत्तीर्ण' : 'थप अभ्यास आवश्यक छ') : (r.passed ? 'PASSED PRACTICE EXAM' : 'NEEDS MORE PRACTICE') }),
        el('h1', { className: 'section-title tabular', text: `${fmtNum(r.score)} / ${fmtNum(r.totalMarks)}` }),
        el('p', {
          className: 'section-subtitle',
          text: isNe
            ? `सही: ${fmtNum(r.correct)} · गलत: ${fmtNum(r.wrong)} · छाडिएको: ${fmtNum(r.skipped)} · उत्तीर्णांक: ${fmtNum(r.passMark)} · समय: ${formatTimer(r.durationSec)}${r.bsLabel ? ` · ${r.bsLabel}` : ''}`
            : `Correct: ${r.correct} · Wrong: ${r.wrong} · Skipped: ${r.skipped} · Pass Mark: ${r.passMark} · Time: ${formatTimer(r.durationSec)}${r.bsLabel ? ` · ${r.bsLabel}` : ''}`,
        }),
        el('p', { className: 'field-help mt-1', text: isNe ? 'यो व्यक्तिगत अभ्यास नतिजा मात्र हो, आधिकारिक सरकारी परीक्षाको नतिजा होइन।' : 'Practice result only — not an official Nepal DoTM examination certificate.' }),
      ]),
      el('div', { className: 'flex-row' }, [
        r.wrong > 0 ? el('button', { type: 'button', className: 'btn btn-blue', text: isNe ? 'गलत उत्तर मात्र अभ्यास गर्नुहोस्' : 'Retry Wrong Answers', onClick: () => startExam('incorrect') }) : null,
        el('button', { type: 'button', className: 'btn btn-primary', text: isNe ? 'नयाँ परीक्षा' : 'New Mock Exam', onClick: () => startExam('mock') }),
        el('button', { type: 'button', className: 'btn btn-ghost', text: isNe ? 'ड्यासबोर्ड' : 'Dashboard', onClick: () => { view = 'dashboard'; render(); } }),
      ]),
    ])
  );

  // Topic breakdown
  root.appendChild(
    el('div', { className: 'card mt-2', style: 'padding:1.25rem;' }, [
      el('div', { className: 'section-kicker mb-1', text: isNe ? 'विषय अनुसार प्रदर्शन' : 'Accuracy by Syllabus Topic' }),
      el('div', { className: 'likhit-topic-grid' }, Object.entries(r.byTopic).map(([tk, stat]) => {
        const pct = Math.round((stat.correct / stat.total) * 100);
        return el('div', { className: 'likhit-topic-card' }, [
          el('div', { className: 'flex-row', style: 'justify-content:space-between;' }, [
            el('strong', { text: topicLabel(tk, lang) }),
            el('span', { className: 'tabular', text: `${fmtNum(stat.correct)}/${fmtNum(stat.total)} (${fmtNum(pct)}%)` }),
          ]),
          el('div', { className: 'likhit-bar-track' }, [
            el('div', { className: 'likhit-bar-fill', style: `width:${pct}%;` }),
          ]),
        ]);
      })),
    ])
  );

  // Answer review
  root.appendChild(
    el('div', { className: 'section-header mt-3', style: 'margin-bottom:1rem;' }, [
      el('h2', { className: 'section-title', style: 'font-size:1.35rem;', text: isNe ? 'उत्तर समीक्षा' : 'Answer Review' }),
      el('div', { className: 'flex-row' }, [
        ['all', isNe ? `सबै (${fmtNum(questions.length)})` : `All (${questions.length})`],
        ['wrong', isNe ? `गलत (${fmtNum(r.wrong)})` : `Wrong (${r.wrong})`],
        ['skipped', isNe ? `छाडिएको (${fmtNum(r.skipped)})` : `Skipped (${r.skipped})`],
      ].map(([k, lbl]) =>
        el('button', { type: 'button', className: `btn btn-sm ${reviewFilter === k ? 'btn-primary' : 'btn-ghost'}`, text: lbl, onClick: () => { reviewFilter = k; render(); } })
      )),
    ])
  );

  const list = el('div', { className: 'form-grid' });
  for (const { q, idx, picked } of filteredQs) {
    const opts = (isNe && q.options_ne && q.options_ne.filter(Boolean).length === 4) ? q.options_ne : q.options_en;
    const ok = picked === q.correct_index;
    const signSvg = q.sign_code ? createRoadSignSvg(q.sign_code, 84) : null;
    list.appendChild(
      el('div', { className: `card likhit-review-item ${picked === undefined ? 'skipped' : (ok ? 'correct' : 'wrong')}` }, [
        el('div', { className: 'flex-row', style: 'align-items:flex-start;gap:1rem;' }, [
          signSvg ? el('div', { style: 'flex-shrink:0;' }, [signSvg]) : null,
          el('div', { style: 'flex:1;min-width:0;' }, [
            el('div', { className: 'meta-inline' }, [
              el('strong', { text: `Q${fmtNum(idx + 1)}` }),
              el('span', { text: '·' }),
              el('span', { text: topicLabel(q.topic, lang) }),
              el('span', { text: '·' }),
              el('strong', {
                style: `color:${picked === undefined ? 'var(--text-subtle)' : (ok ? 'var(--success)' : 'var(--danger)')};`,
                text: picked === undefined ? (isNe ? 'छाडिएको' : 'Skipped') : (ok ? (isNe ? `सही (+${fmtNum(mpq)})` : `Correct (+${mpq})`) : (isNe ? 'गलत (०)' : 'Incorrect (0)')),
              }),
              q.source_ref ? el('span', { className: 'field-help', text: `· ${q.source_ref}` }) : null,
            ]),
            el('p', { style: 'margin:0.4rem 0 0.6rem;font-weight:600;', text: (isNe && q.question_ne) ? q.question_ne : q.question_en }),
            el('p', { style: 'margin:0.2rem 0;font-size:0.9rem;color:var(--success);', text: `${isNe ? 'सही उत्तर' : 'Correct Answer'}: ${optLetters[q.correct_index]}. ${opts[q.correct_index]}` }),
            (picked !== undefined && !ok) ? el('p', { style: 'margin:0.2rem 0;font-size:0.9rem;color:var(--danger);', text: `${isNe ? 'तपाईंको उत्तर' : 'Your Answer'}: ${optLetters[picked]}. ${opts[picked]}` }) : null,
            (q.explanation_en || q.explanation_ne) ? el('p', { className: 'field-help mt-1', text: (isNe && q.explanation_ne) ? q.explanation_ne : q.explanation_en }) : null,
          ]),
        ]),
      ])
    );
  }
  root.appendChild(list);
}

function render() {
  const root = document.getElementById('likhit-root');
  if (!root) return;
  clear(root);
  if (view === 'dashboard') renderDashboard(root);
  else if (view === 'topic_pick') renderTopicPicker(root);
  else if (view === 'history') renderHistory(root);
  else if (view === 'stats') renderStats(root);
  else if (view === 'exam') renderExam(root);
  else renderResult(root);
}

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (view !== 'exam') return;
  if (['1', '2', '3', '4'].includes(e.key)) {
    answers[currentIdx] = Number(e.key) - 1;
    render();
  } else if (e.key === 'ArrowRight' && currentIdx < questions.length - 1) {
    currentIdx += 1;
    render();
  } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
    currentIdx -= 1;
    render();
  }
});

window.addEventListener('online', () => {
  isOffline = false;
  flushSyncQueue();
  cacheBankForOffline().then(render);
});
window.addEventListener('offline', () => {
  isOffline = true;
  render();
});

(async () => {
  await bootstrapPage('likhit');
  const params = new URLSearchParams(window.location.search);
  const preCat = (params.get('cat') || '').toUpperCase();
  if (preCat) category = preCat;
  await cacheBankForOffline();
  flushSyncQueue();
  render();
  onLangChange(render);
})();
