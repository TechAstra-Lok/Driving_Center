// Standalone Virtual Trial Simulator Controller — Nepali Identity Edition
// Supports 4 Training Modes (Guided, Free, Trial Exam, Obstacles & 5 Parking Challenges),
// Manual & Automatic Transmission + Clutch, Turn Indicators, Headlights, Rear-View Mirror,
// 5 Control Modes (Touch, Virtual Steering Wheel, Tilt, Keyboard, Gamepad),
// Left/Right-Handed Layout Toggle, Steering Sensitivity Slider, and Offline Badge.

import { TrialSimulatorEngine } from './engine.js';
import { DEFAULT_VEHICLES } from './vehicles.js';

const LOCAL_HISTORY_KEY = 'nip_sim_results_v1';

const DEFAULT_LAYOUTS = [
  {
    code: 'two_wheeler',
    name_en: 'Two-Wheeler Trial Ground (Official PDF)',
    name_ne: 'दुईपाङ्ग्रे ट्रायल ग्राउन्ड (आधिकारिक PDF)',
    is_official_reference: 1,
    verification_note_en: 'Annex-2 PDF: Fig-8 (R1.5/3m), Plank (10×0.5m), U-turn, Zebra+Light, Bumpy (5m, 6 bumps), Ramp (15m: 6/3/6m, 1m high).',
    verification_note_ne: 'अनुसूची-२ PDF: आठ, फल्याक (१०×०.५ मी.), यु-टर्न, जेब्रा+लाइट, बम्पी (५ मी.), र्‍याम्प (१५ मी.)।',
    config: {
      circuitStyle: 'connected_loop', direction: 'ccw_loop',
      groundWidth: 62, groundLength: 28,
      laneZBottom: 3.8, laneZTop: -3.8, entryX: 23.0, exitX: 23.0,
      uTurnCenterX: -14.0, uTurnLaneWidth: 2.0, uTurnInnerR: 2.8, laneWidth: 2.0, curbWidth: 0.20,
      spawn: { x: 22.8, z: 3.8, heading: Math.PI / 2 },
      figure8: { cx: 14.5, cz: 3.8, outerRadius: 3.0, innerRadius: 1.5, centerOffset: 2.25, laneWidth: 1.5 },
      plank: { x: 1.0, z: 3.8, length: 10.0, width: 0.50, height: 0.05, rampLen: 0.10, axis: 'x' },
      zebra: { x: -9.0, z: -3.8, length: 3.0, width: 2.0, stripes: 5, lightX: -7.2, axis: 'x' },
      bumpy: { x: -2.5, z: -3.8, length: 5.0, width: 2.0, platformHeight: 0.10, height: 0.05, bumpWidth: 0.30, bumpCount: 6, spacing: 1.0, rampLen: 0.15, axis: 'x' },
      ramp: { x: 11.0, z: -3.8, approach: 6.0, flat: 3.0, exit: 6.0, width: 3.0, height: 1.0, railingH: 0.70, axis: 'x', dir: 1 },
      booth: { x: 11.0, z: -7.8 },
    },
  },
  {
    code: 'four_wheeler',
    name_en: 'Four-Wheeler Trial Ground (Official PDF)',
    name_ne: 'चारपाङ्ग्रे ट्रायल ग्राउन्ड (आधिकारिक PDF)',
    is_official_reference: 1,
    verification_note_en: 'Annex-3 PDF: Fig-8 (R3/6m), Garage (20×3m, 8.5×3m bay), U-turn, Zebra (4.5m), Hump (16×4m, 5 humps), Ramp (23m).',
    verification_note_ne: 'अनुसूची-३ PDF: आठ, ग्यारेज (२०×३ मी., ८.५×३ मी. बे), यु-टर्न, जेब्रा, हम्प (१६×४ मी.), र्‍याम्प (२३ मी.)।',
    config: {
      circuitStyle: 'connected_loop', direction: 'ccw_loop',
      groundWidth: 96, groundLength: 56,
      laneZBottom: 11.0, laneZTop: -11.0, entryX: 36.5, exitX: 39.0,
      uTurnCenterX: -22.0, uTurnLaneWidth: 4.0, uTurnInnerR: 9.0, laneWidth: 3.0, curbWidth: 0.25,
      spawn: { x: 35.5, z: 11.0, heading: Math.PI / 2 },
      figure8: { cx: 20.0, cz: 11.0, outerRadius: 6.0, innerRadius: 3.0, centerOffset: 4.5, laneWidth: 3.0 },
      garage: { x: -4.0, z: 11.0, mainLength: 20.0, mainWidth: 3.0, opening: 3.0, depth: 8.5, turningRadius: 1.5, dir: 'south' },
      zebra: { x: -16.0, z: -11.0, length: 4.5, width: 4.0, stripes: 5, lightX: -13.0, axis: 'x' },
      hump: { x: -1.5, z: -11.0, length: 16.0, width: 4.0, bumpHeight: 0.10, bumpWidth: 1.0, bumpCount: 5, spacing: 4.0, axis: 'x' },
      ramp: { x: 22.5, z: -11.0, approach: 8.5, flat: 6.0, exit: 8.5, width: 5.0, height: 1.5, railingH: 0.70, axis: 'x', dir: 1 },
      booth: { x: 22.5, z: -16.8 },
    },
  },
  {
    code: 'minibus',
    name_en: 'Mini Bus Practice Ground',
    name_ne: 'मिनी बस अभ्यास ग्राउन्ड',
    is_official_reference: 0,
    verification_note_en: 'Configurable practice layout — verify official measurements before exam claims.',
    verification_note_ne: 'समायोज्य अभ्यास लेआउट — आधिकारिक नाप पुष्टि हुन बाँकी।',
    config: {
      circuitStyle: 'connected_loop', direction: 'ccw_loop',
      groundWidth: 118, groundLength: 68,
      laneZBottom: 13.5, laneZTop: -13.5, entryX: 46.0, exitX: 46.0,
      uTurnCenterX: -28.0, uTurnLaneWidth: 4.8, uTurnInnerR: 11.1, laneWidth: 3.8, curbWidth: 0.25,
      spawn: { x: 44.0, z: 13.5, heading: Math.PI / 2 },
      figure8: { cx: 26.0, cz: 13.5, outerRadius: 8.0, innerRadius: 4.0, centerOffset: 6.0, laneWidth: 4.0 },
      garage: { x: -4.0, z: 13.5, mainLength: 24.0, mainWidth: 4.2, opening: 3.8, depth: 10.5, turningRadius: 2.0, dir: 'south' },
      zebra: { x: -20.0, z: -13.5, length: 5.0, width: 4.8, stripes: 5, lightX: -16.8, axis: 'x' },
      hump: { x: -2.0, z: -13.5, length: 18.0, width: 4.8, bumpHeight: 0.12, bumpWidth: 1.0, bumpCount: 5, spacing: 4.0, axis: 'x' },
      ramp: { x: 27.0, z: -13.5, approach: 10.0, flat: 7.0, exit: 10.0, width: 5.6, height: 1.5, railingH: 0.70, axis: 'x', dir: 1 },
      booth: { x: 27.0, z: -19.8 },
    },
  },
  {
    code: 'bus',
    name_en: 'Bus Practice Ground',
    name_ne: 'बस अभ्यास ग्राउन्ड',
    is_official_reference: 0,
    verification_note_en: 'Configurable practice layout — verify official measurements before exam claims.',
    verification_note_ne: 'समायोज्य अभ्यास लेआउट — आधिकारिक नाप पुष्टि हुन बाँकी।',
    config: {
      circuitStyle: 'connected_loop', direction: 'ccw_loop',
      groundWidth: 146, groundLength: 84,
      laneZBottom: 16.5, laneZTop: -16.5, entryX: 56.0, exitX: 56.0,
      uTurnCenterX: -34.0, uTurnLaneWidth: 5.6, uTurnInnerR: 13.7, laneWidth: 4.6, curbWidth: 0.30,
      spawn: { x: 54.0, z: 16.5, heading: Math.PI / 2 },
      figure8: { cx: 33.0, cz: 16.5, outerRadius: 10.8, innerRadius: 5.6, centerOffset: 8.2, laneWidth: 5.2 },
      garage: { x: -4.0, z: 16.5, mainLength: 28.0, mainWidth: 5.0, opening: 4.6, depth: 13.5, turningRadius: 2.6, dir: 'south' },
      zebra: { x: -24.0, z: -16.5, length: 5.5, width: 5.6, stripes: 5, lightX: -20.5, axis: 'x' },
      hump: { x: -2.0, z: -16.5, length: 22.0, width: 5.6, bumpHeight: 0.12, bumpWidth: 1.2, bumpCount: 5, spacing: 4.8, axis: 'x' },
      ramp: { x: 32.0, z: -16.5, approach: 12.0, flat: 9.0, exit: 12.0, width: 6.4, height: 1.5, railingH: 0.70, axis: 'x', dir: 1 },
      booth: { x: 32.0, z: -23.5 },
    },
  },
];

const DEFAULT_LEVELS = [
  { code: 'trial_circuit', name_en: 'Full Connected Circuit', name_ne: 'पूर्ण जडित सर्किट', mode: 'exam', layout_code: 'four_wheeler', params: { focus: 'circuit' } },
  { code: 'parallel_parking', name_en: 'Parallel Parking', name_ne: 'प्यारलल पार्किङ', mode: 'parking', layout_code: 'four_wheeler', params: { parkType: 'parallel', bayLength: 6.4, bayWidth: 2.4, holdSec: 2.0 } },
  { code: 'reverse_parking', name_en: 'Reverse Bay Parking', name_ne: 'रिभर्स पार्किङ', mode: 'parking', layout_code: 'four_wheeler', params: { parkType: 'reverse', bayLength: 5.6, bayWidth: 2.7, holdSec: 2.0 } },
  { code: 'garage_parking', name_en: 'Garage T-Bay Parking', name_ne: 'ग्यारेज टी-बे पार्किङ', mode: 'parking', layout_code: 'four_wheeler', params: { parkType: 'garage', bayLength: 8.5, bayWidth: 3.0, holdSec: 2.0 } },
  { code: 'between_obstacles', name_en: 'Between Obstacles', name_ne: 'अवरोध बीच पार्किङ', mode: 'parking', layout_code: 'four_wheeler', params: { parkType: 'obstacles', bayLength: 5.8, bayWidth: 2.5, holdSec: 2.0 } },
  { code: 'tight_parking', name_en: 'Tight Precision Parking', name_ne: 'साँघुरो पार्किङ', mode: 'parking', layout_code: 'four_wheeler', params: { parkType: 'tight', bayLength: 5.2, bayWidth: 2.25, holdSec: 2.0 } },
  { code: 'obs_figure8', name_en: 'Drill: Figure-8', name_ne: 'अभ्यास: आठ (Figure-8)', mode: 'obstacle', layout_code: 'four_wheeler', params: { obstacle: 'figure8' } },
  { code: 'obs_ramp', name_en: 'Drill: Hill Ramp', name_ne: 'अभ्यास: उकालो र्‍याम्प', mode: 'obstacle', layout_code: 'four_wheeler', params: { obstacle: 'ramp' } },
  { code: 'obs_humps', name_en: 'Drill: Humps / Bumpy', name_ne: 'अभ्यास: हम्प / बम्पी', mode: 'obstacle', layout_code: 'four_wheeler', params: { obstacle: 'hump' } },
  { code: 'obs_plank', name_en: 'Drill: Narrow Plank', name_ne: 'अभ्यास: साँघुरो फल्याक', mode: 'obstacle', layout_code: 'two_wheeler', params: { obstacle: 'plank' } },
  { code: 'obs_zebra', name_en: 'Drill: Signal & Zebra', name_ne: 'अभ्यास: ट्राफिक लाइट र जेब्रा', mode: 'obstacle', layout_code: 'four_wheeler', params: { obstacle: 'zebra' } },
];

const FIXED_VEHICLE_ORDER = ['scooter', 'motorcycle', 'car', 'minibus', 'bus'];

const COPY = {
  en: {
    title: 'Nepal Driving Trial Simulator',
    sub: 'Choose your official driving category to preview the vehicle and begin realistic 3D trial practice.',
    selectLabel: 'Select Driving Category',
    placeholder: 'Select Category',
    disclaimer: 'Practice tool only — scores (70/100) are not official government exam results.',
    back: 'Website',
    likhit: 'Likhit Exam',
    startPractice: 'START PRACTICE',
    startExam: 'TRIAL EXAM MODE',
    settings: 'Settings',
    startLevel: 'Start Selected Drill',
    levels: 'Optional Drills & 5 Parking Challenges',
    controlsSec: 'Driving & Graphics Settings',
    howto: 'Controls Guide',
    history: 'Results',
    reset: 'Reset (R)',
    camera: 'Cam (C)',
    mirror: 'Mirror (V)',
    horn: 'Horn (H)',
    pause: 'Pause',
    resume: 'Resume',
    finish: 'Finish',
    menu: 'Back',
    audio: 'Sound',
    speed: 'KM/H',
    gear: 'GEAR',
    score: 'SCORE',
    time: 'TIME',
    hideDock: '▾ Hide Dock',
    showDock: '▴ Controls',
    restartEngine: 'Restart Engine (I)',
    controlsHelp: 'Keyboard: W/A/S/D or Arrows drive · Space handbrake · Shift clutch (Manual) · Z/X shift gear · M auto/manual · I restart engine · Q/E turn indicators · L headlights · V rear-view mirror · H horn · R reset · C camera (Third / Hood / Cockpit / Rear / Top) · Esc pause. Mobile: use Touch Buttons, Virtual Wheel, or Tilt Steering.',
  },
  ne: {
    title: 'नेपाल ड्राइभिङ ट्रायल सिमुलेटर',
    sub: 'आधिकारिक सवारी वर्ग छान्नुहोस् र वास्तविक ३डी ट्रायल ग्राउन्डमा अभ्यास सुरु गर्नुहोस्।',
    selectLabel: 'सवारी वर्ग छान्नुहोस्',
    placeholder: 'वर्ग छान्नुहोस्',
    disclaimer: 'यो अभ्यास उपकरण मात्र हो — आधिकारिक सरकारी परीक्षाको नतिजा होइन।',
    back: 'वेबसाइट',
    likhit: 'लिखित परीक्षा',
    startPractice: 'अभ्यास सुरु गर्नुहोस्',
    startExam: 'ट्रायल परीक्षा मोड',
    settings: 'सेटिङहरू',
    startLevel: 'छानिएको अभ्यास सुरु',
    levels: 'ऐच्छिक अभ्यास र ५ पार्किङ चुनौती',
    controlsSec: 'ड्राइभिङ र ग्राफिक्स सेटिङ',
    howto: 'कन्ट्रोल गाइड',
    history: 'नतिजाहरू',
    reset: 'रिसेट (R)',
    camera: 'क्यामेरा (C)',
    mirror: 'ऐना (V)',
    horn: 'हर्न (H)',
    pause: 'रोक्नुहोस्',
    resume: 'जारी',
    finish: 'सम्पन्न',
    menu: 'फर्किनुहोस्',
    audio: 'आवाज',
    speed: 'कि.मी./घ.',
    gear: 'गियर',
    score: 'अंक',
    time: 'समय',
    hideDock: '▾ लुकाउनुहोस्',
    showDock: '▴ कन्ट्रोल',
    restartEngine: 'इन्जिन स्टार्ट (I)',
    controlsHelp: 'किबोर्ड: W/A/S/D वा Arrow ड्राइभ · Space ह्यान्डब्रेक · Shift क्लच · Z/X गियर परिवर्तन · M म्यानुअल/अटो · I इन्जिन स्टार्ट · Q/E इन्डिकेटर · L हेडलाइट · V ऐना · H हर्न · R रिसेट · C क्यामेरा · Esc पज। मोबाइल: टच बटन, भर्चुअल स्टेयरिङ ह्वील वा टिल्ट स्टेयरिङ।',
  },
};

function h(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') n.className = String(v);
    else if (k === 'text') n.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else n.setAttribute(k, String(v));
  }
  for (const c of (Array.isArray(children) ? children : [children])) {
    if (c === null || c === undefined || c === false) continue;
    n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return n;
}

let lang = (() => { try { return localStorage.getItem('nip_lang') === 'ne' ? 'ne' : 'en'; } catch { return 'en'; } })();
let vehicles = DEFAULT_VEHICLES;
let layouts = DEFAULT_LAYOUTS;
let levels = DEFAULT_LEVELS;
let scoring = null;
let selectedVehicle = 'car';
let selectedLayout = 'four_wheeler';
let selectedLevelCode = 'trial_circuit';
let selectedDifficulty = 'standard';
let selectedGraphics = 'high';
let transmission = 'auto';
let controlMode = 'touch'; // 'touch' | 'wheel' | 'tilt' | 'keyboard' | 'gamepad'
let leftHanded = false;
let steeringSensitivity = 1.0;
let screen = 'menu';
let lastResult = null;
let dockCollapsed = false;
let noticeText = '';
let noticeTimer = null;
let tiltBound = false;

const uiRoot = document.getElementById('sim-ui-root');
const mountEl = document.getElementById('sim-canvas-mount');
let telemetryRefs = {};
let minimapCanvas = null;

function enableTiltIfSupported() {
  if (tiltBound) return;
  const attach = () => {
    window.addEventListener('deviceorientation', (e) => {
      if (controlMode !== 'tilt') return;
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0; // -90..90
      engine.setTiltSteer(Math.max(-1, Math.min(1, -gamma / 28)));
    });
    tiltBound = true;
  };
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission().then((res) => {
      if (res === 'granted') attach();
      else showNotice('Motion sensor permission denied — switch to Wheel or Touch.', true);
    }).catch(() => showNotice('Tilt steering unavailable on this device.', true));
  } else if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
    attach();
  } else {
    showNotice('Tilt sensor not available — use Touch or Virtual Wheel.', true);
  }
}

function drawMinimap(t) {
  if (!minimapCanvas || !engine.layout) return;
  const ctx = minimapCanvas.getContext('2d');
  const w = minimapCanvas.width;
  const hgt = minimapCanvas.height;

  ctx.clearRect(0, 0, w, hgt);
  ctx.fillStyle = '#1f5c23';
  ctx.fillRect(0, 0, w, hgt);

  if (engine.parkingArena) {
    const scale = Math.min((w - 14) / 30, (hgt - 14) / 26);
    const mx = (wx) => w * 0.5 + wx * scale;
    const mz = (wz) => hgt * 0.5 + wz * scale;
    ctx.fillStyle = '#334155';
    ctx.fillRect(mx(-15), mz(-13), 30 * scale, 26 * scale);
    const bc = engine.parkingArena.bayCenter;
    ctx.fillStyle = t.parkInside ? '#22c55e' : '#facc15';
    ctx.fillRect(mx(bc.x - 2.5), mz(bc.z - 2.5), 5 * scale, 5 * scale);
    ctx.save();
    ctx.translate(mx(t.x), mz(t.z));
    ctx.rotate(-t.heading);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(4, 4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }

  const cfg = engine.layout.config;
  const gw = cfg.groundWidth || 70;
  const gl = cfg.groundLength || 36;
  const scale = Math.min((w - 14) / gw, (hgt - 14) / gl);
  const mx = (wx) => w * 0.5 + wx * scale;
  const mz = (wz) => hgt * 0.5 + wz * scale;

  if (cfg.circuitStyle === 'connected_loop') {
    const zB = cfg.laneZBottom;
    const zT = cfg.laneZTop;
    const uX = cfg.uTurnCenterX;
    const rad = Math.abs(zB - zT) * 0.5;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(5, (cfg.laneWidth || 2.5) * scale * 1.15);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx(cfg.entryX + 2), mz(zB));
    ctx.lineTo(mx(uX), mz(zB));
    ctx.arc(mx(uX), mz(0), rad * scale, Math.PI * 0.5, Math.PI * 1.5, false);
    ctx.lineTo(mx(cfg.exitX + 2), mz(zT));
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1;
    if (cfg.figure8) {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(mx(cfg.figure8.cx + s * cfg.figure8.centerOffset), mz(cfg.figure8.cz), cfg.figure8.outerRadius * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (cfg.zebra) {
      ctx.fillStyle = t.lightColor === 'red' ? '#ef4444' : (t.lightColor === 'yellow' ? '#facc15' : '#22c55e');
      ctx.beginPath();
      ctx.arc(mx(cfg.zebra.x), mz(cfg.zebra.z), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(mx(t.x), mz(t.z));
  ctx.rotate(-t.heading);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(4, 4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
  ctx.restore();
}

const engine = new TrialSimulatorEngine(mountEl, {
  onTelemetry: (t) => {
    if (telemetryRefs.speed) telemetryRefs.speed.textContent = String(t.speedKmh);
    if (telemetryRefs.gear) telemetryRefs.gear.textContent = t.gear;
    if (telemetryRefs.score) telemetryRefs.score.textContent = String(t.score);
    if (telemetryRefs.time) telemetryRefs.time.textContent = `${Math.floor(t.elapsedSec)}s`;
    if (telemetryRefs.light) {
      telemetryRefs.light.style.display = t.parkMode ? 'none' : 'inline-block';
      telemetryRefs.light.className = `light-pill ${t.lightColor}`;
      telemetryRefs.light.textContent = `${t.lightColor.toUpperCase()} ${t.lightRemaining}s`;
    }
    if (telemetryRefs.indL) telemetryRefs.indL.className = `sig-chip${t.indicatorLeft ? ' blink' : ''}`;
    if (telemetryRefs.indR) telemetryRefs.indR.className = `sig-chip${t.indicatorRight ? ' blink' : ''}`;
    if (telemetryRefs.hl) telemetryRefs.hl.className = `sig-chip${t.headlights ? ' blue-on' : ''}`;
    if (telemetryRefs.mir) telemetryRefs.mir.className = `sig-chip${t.showMirror ? ' on' : ''}`;
    if (telemetryRefs.mirrorFrame) telemetryRefs.mirrorFrame.style.display = t.showMirror && window.innerWidth >= 420 ? 'block' : 'none';

    if (telemetryRefs.stallBanner) {
      telemetryRefs.stallBanner.style.display = t.engineStalled ? 'flex' : 'none';
    }
    if (telemetryRefs.guide) {
      telemetryRefs.guide.style.display = t.guidedHint ? 'block' : 'none';
      telemetryRefs.guide.textContent = t.guidedHint;
    }
    if (telemetryRefs.parkWrap) {
      telemetryRefs.parkWrap.style.display = t.parkMode ? 'block' : 'none';
      if (telemetryRefs.parkFill) telemetryRefs.parkFill.style.width = `${t.parkPct}%`;
      if (telemetryRefs.parkLbl) {
        telemetryRefs.parkLbl.textContent = t.parkInside
          ? (t.parkAligned ? `Aligned — Hold ${Math.round(t.parkPct)}%` : 'Inside bay — straighten wheel')
          : 'Park inside yellow bay';
      }
    }
    if (telemetryRefs.stations && t.visitedZones) {
      telemetryRefs.stations.style.display = t.parkMode ? 'none' : 'flex';
      const z = t.visitedZones;
      const items = [
        ['8', z.fig8],
        [engine.layout?.config?.plank ? 'PLK' : 'BAY', z.mid],
        ['U', z.uturn],
        ['Z', z.zebra],
        ['BMP', z.bumps],
        ['RMP', z.ramp],
        ['FIN', z.finish],
      ];
      telemetryRefs.stations.textContent = '';
      for (const [lbl, done] of items) {
        telemetryRefs.stations.appendChild(h('span', { className: `st-dot${done ? ' done' : ''}`, text: lbl }));
      }
    }
    drawMinimap(t);
  },
  onMistake: (ev) => showNotice(lang === 'ne' ? ev.label_ne : ev.label_en, false),
  onNotice: (msg) => showNotice(msg, true),
  onCameraChange: (mode) => showNotice(`Camera: ${mode.toUpperCase()}`, true),
  onMirrorChange: (show) => {
    if (telemetryRefs.mirrorFrame) telemetryRefs.mirrorFrame.style.display = show ? 'block' : 'none';
    showNotice(show ? 'Rear-View Mirror ON' : 'Rear-View Mirror OFF', true);
  },
  onFinish: () => {
    showNotice(lang === 'ne' ? 'बधाई छ! चुनौती पूरा भयो।' : 'Challenge Completed!', 'ok');
    setTimeout(() => saveResult(engine.mode), 850);
  },
  onEscape: () => {
    if (screen === 'hud') {
      engine.setPaused(!engine.paused);
      render();
    }
  },
});

function c() { return COPY[lang]; }

function showNotice(msg, tone = false) {
  noticeText = msg;
  clearTimeout(noticeTimer);
  const existing = document.getElementById('sim-hud-notice');
  if (existing) {
    existing.textContent = msg;
    existing.className = `hud-notice${tone === 'ok' ? ' ok' : (tone ? ' info' : '')}`;
    existing.style.display = 'block';
  }
  noticeTimer = setTimeout(() => {
    noticeText = '';
    const node = document.getElementById('sim-hud-notice');
    if (node) node.style.display = 'none';
  }, 2400);
}

function getLocalHistory() {
  try { return JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]'); } catch { return []; }
}

async function saveResult(mode) {
  const passThresh = scoring?.pass_threshold || 70;
  const result = {
    vehicle_code: selectedVehicle,
    layout_code: selectedLayout,
    level_code: selectedLevelCode,
    mode,
    difficulty: selectedDifficulty,
    transmission,
    score: engine.score,
    passed_practice: engine.score >= passThresh,
    duration_sec: Math.round(engine.elapsedSec * 10) / 10,
    mistakes: engine.mistakes.map((m) => m.label_en),
    date_iso: new Date().toISOString().slice(0, 10),
  };
  const hist = [result, ...getLocalHistory()].slice(0, 25);
  try { localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(hist)); } catch { /* ignore */ }
  try {
    const res = await fetch('/api/v1/simulator/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
    if (res.ok) {
      const payload = await res.json();
      result.bs_label = payload?.data?.completed_bs_en || '';
    }
  } catch { /* offline fallback kept locally */ }
  lastResult = result;
  screen = 'result';
  engine.setPaused(true);
  render();
}

function startRun(mode, overrideLevelCode = null) {
  if (overrideLevelCode) selectedLevelCode = overrideLevelCode;
  const lvl = levels.find((lv) => lv.code === selectedLevelCode) || levels[0];
  const vSpec = vehicles.find((v) => v.code === selectedVehicle) || vehicles[0];
  const lay = layouts.find((l) => l.code === selectedLayout) || layouts[0];
  if (controlMode === 'tilt') enableTiltIfSupported();
  engine.setGraphicsProfile(selectedGraphics);
  screen = 'hud';
  render();
  engine.startSession({
    vehicleSpec: vSpec,
    layout: lay,
    level: mode === 'level' ? lvl : null,
    scoring,
    mode,
    difficulty: selectedDifficulty,
    transmission,
    controlMode,
    steeringSensitivity,
  });
}

function makeTouchBtn(label, cls, onDown, onUp) {
  const btn = h('button', { type: 'button', className: `touch-btn ${cls}`, text: label });
  const start = (e) => { e.preventDefault(); btn.classList.add('pressed'); onDown(); };
  const end = (e) => { e.preventDefault(); btn.classList.remove('pressed'); onUp(); };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('pointerleave', end);
  return btn;
}

function makeVirtualWheel() {
  const wheel = h('div', { className: 'vwheel-wrap', 'aria-label': 'Virtual Steering Wheel' }, [
    h('div', { className: 'vwheel-marker' }),
    h('div', { className: 'vwheel-spoke-h' }),
    h('div', { className: 'vwheel-spoke-v' }),
    h('div', { className: 'vwheel-hub' }),
  ]);
  let dragging = false;
  let startAngle = 0;
  let currentDeg = 0;

  const getAngle = (e) => {
    const r = wheel.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height * 0.5), e.clientX - (r.left + r.width * 0.5));
  };
  const applyDeg = (deg) => {
    currentDeg = Math.max(-135, Math.min(135, deg));
    wheel.style.transform = `rotate(${currentDeg}deg)`;
    engine.setWheelSteer(-currentDeg / 135);
  };
  wheel.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dragging = true;
    wheel.setPointerCapture(e.pointerId);
    startAngle = getAngle(e) - (currentDeg * Math.PI) / 180;
  });
  wheel.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const delta = getAngle(e) - startAngle;
    applyDeg((delta * 180) / Math.PI);
  });
  const release = () => {
    dragging = false;
    applyDeg(0);
  };
  wheel.addEventListener('pointerup', release);
  wheel.addEventListener('pointercancel', release);
  return wheel;
}

function makeOfflineBadge() {
  const on = navigator.onLine;
  return h('span', { className: `offline-badge ${on ? 'online' : 'offline'}`, text: on ? 'ONLINE' : 'OFFLINE READY' });
}

function getOrderedVehicles() {
  return FIXED_VEHICLE_ORDER
    .map((code) => vehicles.find((v) => v.code === code) || DEFAULT_VEHICLES.find((d) => d.code === code))
    .filter(Boolean);
}

function syncPreview() {
  const vSpec = vehicles.find((v) => v.code === selectedVehicle) || DEFAULT_VEHICLES.find((d) => d.code === 'car');
  const lay = layouts.find((l) => l.code === (vSpec.default_layout_code || selectedLayout)) || layouts[0];
  selectedLayout = lay.code;
  engine.showVehiclePreview(vSpec, lay);
}

function returnToMenu() {
  screen = 'menu';
  render();
  syncPreview();
}

function render() {
  uiRoot.textContent = '';
  uiRoot.appendChild(h('div', { className: 'dhaka-top-strip' }));

  const tx = c();
  const langToggle = h('button', {
    type: 'button',
    className: 's-btn',
    text: lang === 'en' ? 'नेपाली' : 'English',
    onClick: () => {
      lang = lang === 'en' ? 'ne' : 'en';
      try { localStorage.setItem('nip_lang', lang); } catch { /* ignore */ }
      render();
    },
  });

  if (screen === 'menu') {
    const ordered = getOrderedVehicles();
    const activeVeh = ordered.find((v) => v.code === selectedVehicle) || ordered[2] || ordered[0];
    const activeLay = layouts.find((l) => l.code === (activeVeh.default_layout_code || selectedLayout)) || layouts[0];
    const selectNode = h('select', {
      id: 'category-select',
      className: 'sim-select',
      'aria-label': tx.selectLabel,
      onChange: (e) => {
        const nextCode = e.target.value;
        if (!nextCode) return;
        selectedVehicle = nextCode;
        const nextVeh = ordered.find((v) => v.code === nextCode);
        if (nextVeh?.default_layout_code) selectedLayout = nextVeh.default_layout_code;
        if (nextCode === 'scooter') transmission = 'auto';
        syncPreview();
        render();
      },
    }, [
      h('option', { value: '', disabled: 'disabled', text: tx.placeholder }),
      ...ordered.map((v) => {
        const opt = h('option', { value: v.code, text: lang === 'ne' ? v.name_ne : v.name_en });
        if (v.code === selectedVehicle) opt.selected = true;
        return opt;
      }),
    ]);

    uiRoot.appendChild(
      h('div', { className: 'sim-menu-shell' }, [
        h('div', { className: 'sim-menu-topbar' }, [
          h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;' }, [
            h('a', { href: '/', className: 's-btn', style: 'text-decoration:none;', text: `← ${tx.back}` }),
            h('a', { href: '/pages/likhit.html', className: 's-btn blue', style: 'text-decoration:none;', text: tx.likhit }),
            makeOfflineBadge(),
          ]),
          langToggle,
        ]),
        h('div', { className: 'sim-menu-bottom' }, [
          h('div', { className: 'sim-minimal-card' }, [
            h('h1', { text: tx.title }),
            h('p', { className: 'sim-minimal-sub', text: tx.sub }),
            h('label', { className: 'sim-select-label', for: 'category-select', text: tx.selectLabel }),
            selectNode,
            h('p', {
              className: 'sim-spec-line',
              text: `${activeVeh.length_m}m × ${activeVeh.width_m}m · WB ${activeVeh.wheelbase_m}m · ${activeVeh.mass_kg}kg · ${lang === 'ne' ? activeLay.name_ne : activeLay.name_en}`,
            }),
            h('div', { className: 'sim-menu-actions' }, [
              h('button', { type: 'button', className: 's-btn primary', text: tx.startPractice, onClick: () => startRun('guided', 'trial_circuit') }),
              h('button', { type: 'button', className: 's-btn active', text: tx.startExam, onClick: () => startRun('exam', 'trial_circuit') }),
            ]),
            h('div', { className: 'sim-menu-footer-row' }, [
              h('span', { className: 'sim-menu-disclaimer', text: tx.disclaimer }),
              h('button', { type: 'button', className: 's-btn', text: tx.settings, onClick: () => { screen = 'settings'; render(); } }),
            ]),
          ]),
        ]),
      ])
    );
    return;
  }

  if (screen === 'settings') {
    const activeLvl = levels.find((lv) => lv.code === selectedLevelCode) || levels[0];
    uiRoot.appendChild(
      h('div', { className: 'sim-overlay' }, [
        h('div', { className: 'sim-panel' }, [
          h('div', { className: 'row-between', style: 'margin-bottom:8px;' }, [
            h('h1', { text: tx.settings }),
            h('button', { type: 'button', className: 's-btn', text: tx.menu, onClick: returnToMenu }),
          ]),

          h('strong', { className: 'sim-sec-label', text: tx.controlsSec }),
          h('div', { className: 'settings-row' }, [
            h('div', { className: 'settings-group' }, [
              h('label', { text: 'Transmission:' }),
              ...[['auto', 'Automatic'], ['manual', 'Manual + Clutch']].map(([k, lbl]) =>
                h('button', {
                  type: 'button',
                  className: `s-btn${transmission === k ? ' active' : ''}`,
                  text: lbl,
                  disabled: selectedVehicle === 'scooter' && k === 'manual' ? 'disabled' : null,
                  onClick: () => { transmission = k; render(); },
                })
              ),
            ]),
            h('div', { className: 'settings-group' }, [
              h('label', { text: 'Controls:' }),
              ...[['touch', 'Touch'], ['wheel', 'Wheel'], ['tilt', 'Tilt'], ['keyboard', 'Keyboard'], ['gamepad', 'Gamepad']].map(([k, lbl]) =>
                h('button', { type: 'button', className: `s-btn${controlMode === k ? ' active' : ''}`, text: lbl, onClick: () => { controlMode = k; render(); } })
              ),
            ]),
            h('div', { className: 'settings-group' }, [
              h('label', { text: 'Handedness:' }),
              h('button', { type: 'button', className: `s-btn${!leftHanded ? ' active' : ''}`, text: 'Right-Handed', onClick: () => { leftHanded = false; render(); } }),
              h('button', { type: 'button', className: `s-btn${leftHanded ? ' active' : ''}`, text: 'Left-Handed', onClick: () => { leftHanded = true; render(); } }),
            ]),
            h('div', { className: 'settings-group' }, [
              h('label', { text: `Steering Sens: ${steeringSensitivity.toFixed(1)}×` }),
              h('input', {
                type: 'range',
                min: '0.5',
                max: '1.8',
                step: '0.1',
                value: String(steeringSensitivity),
                className: 'sens-slider',
                onInput: (e) => {
                  steeringSensitivity = Number(e.target.value);
                  engine.setSteeringSensitivity(steeringSensitivity);
                  const lbl = e.target.previousSibling;
                  if (lbl) lbl.textContent = `Steering Sens: ${steeringSensitivity.toFixed(1)}×`;
                },
              }),
            ]),
            h('div', { className: 'settings-group' }, [
              h('label', { text: 'Difficulty:' }),
              ...['standard', 'strict'].map((d) =>
                h('button', { type: 'button', className: `s-btn${selectedDifficulty === d ? ' active' : ''}`, text: d === 'standard' ? 'Standard' : 'Strict', onClick: () => { selectedDifficulty = d; render(); } })
              ),
            ]),
            h('div', { className: 'settings-group' }, [
              h('label', { text: 'Graphics:' }),
              ...['low', 'medium', 'high', 'ultra'].map((g) =>
                h('button', { type: 'button', className: `s-btn${selectedGraphics === g ? ' active' : ''}`, text: g, onClick: () => { selectedGraphics = g; engine.setGraphicsProfile(g); render(); } })
              ),
            ]),
          ]),

          h('strong', { className: 'sim-sec-label', text: tx.levels }),
          h('div', { className: 'sim-grid' }, levels.filter((lv) => lv.is_enabled !== 0).map((lv) =>
            h('button', {
              type: 'button',
              className: `sim-choice${selectedLevelCode === lv.code ? ' selected' : ''}`,
              onClick: () => {
                selectedLevelCode = lv.code;
                if (lv.code === 'obs_plank' && selectedVehicle !== 'scooter' && selectedVehicle !== 'motorcycle') {
                  selectedVehicle = 'motorcycle';
                  selectedLayout = 'two_wheeler';
                  syncPreview();
                }
                render();
              },
            }, [
              h('strong', { text: lang === 'ne' ? lv.name_ne : lv.name_en }),
              h('span', { text: lv.mode.toUpperCase() }),
            ])
          )),

          h('div', { className: 'row-between', style: 'margin-top:12px;' }, [
            h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
              h('button', { type: 'button', className: 's-btn primary', text: `${tx.startLevel}: ${lang === 'ne' ? activeLvl.name_ne : activeLvl.name_en}`, onClick: () => startRun(activeLvl.code === 'trial_circuit' ? 'guided' : 'level', activeLvl.code) }),
              h('button', { type: 'button', className: 's-btn blue', text: 'Free Roam', onClick: () => startRun('free', 'trial_circuit') }),
            ]),
            h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, [
              h('button', { type: 'button', className: 's-btn', text: tx.howto, onClick: () => { screen = 'howto'; render(); } }),
              h('button', { type: 'button', className: 's-btn', text: tx.history, onClick: () => { screen = 'history'; render(); } }),
            ]),
          ]),
        ]),
      ])
    );
    return;
  }

  if (screen === 'howto') {
    uiRoot.appendChild(
      h('div', { className: 'sim-overlay' }, [
        h('div', { className: 'sim-panel', style: 'max-width:560px;' }, [
          h('h1', { text: tx.howto }),
          h('p', { text: tx.controlsHelp }),
          h('button', { type: 'button', className: 's-btn primary', text: tx.menu, onClick: returnToMenu }),
        ]),
      ])
    );
    return;
  }

  if (screen === 'history') {
    const hist = getLocalHistory();
    uiRoot.appendChild(
      h('div', { className: 'sim-overlay' }, [
        h('div', { className: 'sim-panel' }, [
          h('div', { className: 'row-between' }, [
            h('h1', { text: tx.history }),
            h('button', { type: 'button', className: 's-btn', text: tx.menu, onClick: returnToMenu }),
          ]),
          hist.length
            ? h('table', { className: 'table-mini' }, [
              h('thead', {}, [h('tr', {}, ['Date', 'Vehicle', 'Challenge', 'Gearbox', 'Score', 'Time'].map((x) => h('th', { text: x })))]),
              h('tbody', {}, hist.map((r) => h('tr', {}, [
                h('td', { text: r.bs_label || r.date_iso }),
                h('td', { text: r.vehicle_code }),
                h('td', { text: r.level_code || r.mode }),
                h('td', { text: r.transmission || 'auto' }),
                h('td', { text: `${r.score} (${r.passed_practice ? 'Pass' : 'Retry'})` }),
                h('td', { text: `${r.duration_sec}s` }),
              ]))),
            ])
            : h('p', { text: 'No completed practice runs recorded yet.' }),
        ]),
      ])
    );
    return;
  }

  if (screen === 'result' && lastResult) {
    uiRoot.appendChild(
      h('div', { className: 'sim-overlay' }, [
        h('div', { className: 'sim-panel', style: 'max-width:480px;' }, [
          h('h1', { text: lastResult.passed_practice ? 'Practice Passed!' : 'Keep Practicing' }),
          h('div', { className: 'disclaimer-box', text: tx.disclaimer }),
          h('p', { text: `Vehicle: ${lastResult.vehicle_code} · Challenge: ${lastResult.level_code || lastResult.mode}` }),
          h('p', { text: `Score: ${lastResult.score} / 100 · Time: ${lastResult.duration_sec}s · Mistakes: ${lastResult.mistakes.length}` }),
          lastResult.mistakes.length ? h('p', { style: 'font-size:0.8rem;color:#fca5a5;', text: `Flags: ${[...new Set(lastResult.mistakes)].join(', ')}` }) : null,
          lastResult.bs_label ? h('p', { text: `Recorded Date: ${lastResult.bs_label}` }) : null,
          h('div', { className: 'row-between' }, [
            h('button', { type: 'button', className: 's-btn primary', text: tx.reset, onClick: () => startRun(lastResult.mode, lastResult.level_code) }),
            h('button', { type: 'button', className: 's-btn', text: tx.menu, onClick: returnToMenu }),
          ]),
        ]),
      ])
    );
    return;
  }

  // Active HUD
  const mirrorFrame = h('div', { className: 'mirror-frame', style: engine.showMirror && window.innerWidth >= 420 ? 'display:block;' : 'display:none;' }, [
    h('span', { className: 'mirror-frame-tag', text: 'REAR VIEW' }),
  ]);

  telemetryRefs = {
    speed: h('strong', { text: '0' }),
    gear: h('strong', { className: 'gear-val', text: transmission === 'manual' ? '1' : 'D' }),
    score: h('strong', { text: String(engine.score) }),
    time: h('strong', { text: '0s' }),
    light: h('span', { className: 'light-pill green', text: 'GREEN' }),
    stations: h('div', { className: 'station-strip' }),
    indL: h('button', { type: 'button', className: 'sig-chip', text: '◀ Q', onClick: () => engine.toggleLeftIndicator() }),
    indR: h('button', { type: 'button', className: 'sig-chip', text: 'E ▶', onClick: () => engine.toggleRightIndicator() }),
    hl: h('button', { type: 'button', className: 'sig-chip', text: 'HL (L)', onClick: () => engine.toggleHeadlights() }),
    mir: h('button', { type: 'button', className: `sig-chip${engine.showMirror ? ' on' : ''}`, text: 'MIR (V)', onClick: () => engine.toggleMirror() }),
    mirrorFrame,
    guide: h('div', { className: 'hud-guide-banner', style: 'display:none;' }),
    parkWrap: h('div', { className: 'park-progress-wrap', style: 'display:none;' }),
    parkLbl: h('div', { className: 'park-progress-label', text: 'Park inside yellow bay' }),
    parkFill: h('div', { className: 'park-progress-fill', style: 'width:0%;' }),
    stallBanner: h('div', { className: 'stall-banner', style: 'display:none;' }, [
      h('span', { text: 'ENGINE STALLED!' }),
      h('button', { type: 'button', className: 's-btn active', text: tx.restartEngine, onClick: () => engine.restartEngine() }),
    ]),
  };
  telemetryRefs.parkWrap.appendChild(telemetryRefs.parkLbl);
  telemetryRefs.parkWrap.appendChild(h('div', { className: 'park-progress-track' }, [telemetryRefs.parkFill]));

  minimapCanvas = h('canvas', { width: '160', height: '84', className: 'minimap-canvas' });
  uiRoot.appendChild(mirrorFrame);

  uiRoot.appendChild(
    h('div', { className: 'hud-top' }, [
      h('div', { style: 'display:flex;flex-direction:column;gap:5px;' }, [
        h('div', { className: 'hud-brand' }, [
          h('a', { href: '/', text: `← ${tx.back}` }),
          h('span', { className: 'veh-label', text: selectedVehicle.toUpperCase() }),
          telemetryRefs.light,
          makeOfflineBadge(),
        ]),
        h('div', { className: 'hud-signals' }, [telemetryRefs.indL, telemetryRefs.indR, telemetryRefs.hl, telemetryRefs.mir]),
        telemetryRefs.stations,
        telemetryRefs.parkWrap,
      ]),
      h('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:5px;' }, [
        h('div', { className: 'hud-telemetry' }, [
          h('div', {}, [telemetryRefs.speed, h('span', { className: 'metric-label', text: tx.speed })]),
          h('div', {}, [telemetryRefs.gear, h('span', { className: 'metric-label', text: tx.gear })]),
          h('div', {}, [telemetryRefs.score, h('span', { className: 'metric-label', text: tx.score })]),
          h('div', {}, [telemetryRefs.time, h('span', { className: 'metric-label', text: tx.time })]),
        ]),
        minimapCanvas,
      ]),
    ])
  );

  uiRoot.appendChild(
    h('div', { id: 'sim-hud-notice', className: 'hud-notice', style: noticeText ? 'display:block;' : 'display:none;', text: noticeText })
  );
  uiRoot.appendChild(telemetryRefs.guide);
  uiRoot.appendChild(telemetryRefs.stallBanner);

  // Control Clusters (Steering vs Pedals, swapped cleanly when leftHanded is active)
  const steerCluster = controlMode === 'wheel'
    ? h('div', { className: 'touch-cluster' }, [makeVirtualWheel()])
    : (controlMode === 'tilt'
      ? h('div', { className: 'touch-cluster' }, [h('div', { className: 'sig-chip on', text: 'TILT ACTIVE' })])
      : h('div', { className: 'touch-cluster' }, [
        makeTouchBtn('◀', '', () => engine.setTouchInput({ steer: 1 }), () => engine.setTouchInput({ steer: 0 })),
        makeTouchBtn('▶', '', () => engine.setTouchInput({ steer: -1 }), () => engine.setTouchInput({ steer: 0 })),
      ]));

  const pedalCluster = h('div', { className: 'touch-cluster' }, [
    transmission === 'manual' ? makeTouchBtn('G−', 'sm', () => engine.shiftGear(-1), () => {}) : null,
    transmission === 'manual' ? makeTouchBtn('G+', 'sm', () => engine.shiftGear(1), () => {}) : null,
    transmission === 'manual' ? makeTouchBtn('CLU', 'pedal-clutch sm', () => engine.setTouchInput({ clutch: 1 }), () => engine.setTouchInput({ clutch: 0 })) : null,
    makeTouchBtn('H', 'sm', () => engine.honk(), () => {}),
    makeTouchBtn('P', 'sm', () => engine.setTouchInput({ handbrake: true }), () => engine.setTouchInput({ handbrake: false })),
    makeTouchBtn('BRK', 'pedal-brake', () => engine.setTouchInput({ brake: 1 }), () => engine.setTouchInput({ brake: 0 })),
    makeTouchBtn('GAS', 'pedal-gas', () => engine.setTouchInput({ throttle: 1 }), () => engine.setTouchInput({ throttle: 0 })),
  ]);

  if (controlMode !== 'keyboard') {
    uiRoot.appendChild(
      h('div', { className: `touch-controls${leftHanded ? ' left-handed' : ''}` }, [steerCluster, pedalCluster])
    );
  }

  const dock = h('div', { className: `dock-wrap${dockCollapsed ? ' collapsed' : ''}` }, [
    h('button', {
      type: 'button',
      className: 'dock-toggle',
      text: dockCollapsed ? tx.showDock : tx.hideDock,
      onClick: () => { dockCollapsed = !dockCollapsed; render(); },
    }),
    h('div', { className: 'dock-bar' }, [
      h('button', { type: 'button', className: 's-btn', text: tx.reset, onClick: () => engine.resetVehicle() }),
      h('button', { type: 'button', className: 's-btn', text: tx.camera, onClick: () => showNotice(`Camera: ${engine.cycleCamera().toUpperCase()}`, true) }),
      h('button', { type: 'button', className: 's-btn', text: tx.mirror, onClick: () => engine.toggleMirror() }),
      h('button', { type: 'button', className: 's-btn', text: selectedVehicle === 'scooter' ? 'CVT Auto' : (transmission === 'manual' ? 'Manual' : 'Auto'), disabled: selectedVehicle === 'scooter' ? 'disabled' : null, onClick: () => { if (selectedVehicle === 'scooter') return; transmission = transmission === 'manual' ? 'auto' : 'manual'; engine.setTransmission(transmission); render(); } }),
      h('button', { type: 'button', className: 's-btn', text: engine.paused ? tx.resume : tx.pause, onClick: () => { engine.setPaused(!engine.paused); render(); } }),
      h('button', { type: 'button', className: `s-btn${engine.audio.enabled ? ' active' : ''}`, text: tx.audio, onClick: () => { engine.audio.toggle(); render(); } }),
      h('button', { type: 'button', className: 's-btn primary', text: tx.finish, onClick: () => saveResult(engine.mode) }),
      langToggle,
      h('button', { type: 'button', className: 's-btn', text: tx.menu, onClick: returnToMenu }),
    ]),
  ]);
  uiRoot.appendChild(dock);
}

window.addEventListener('online', () => { if (screen === 'menu') render(); });
window.addEventListener('offline', () => { if (screen === 'menu') render(); });

(async () => {
  try {
    const res = await fetch('/api/v1/simulator/config');
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data?.vehicles) && json.data.vehicles.length) {
        vehicles = json.data.vehicles.map((apiV) => {
          const fallback = DEFAULT_VEHICLES.find((d) => d.code === apiV.code) || DEFAULT_VEHICLES[0];
          return { ...fallback, ...apiV };
        });
      }
      if (Array.isArray(json?.data?.layouts) && json.data.layouts.length) {
        layouts = json.data.layouts;
      }
      if (Array.isArray(json?.data?.levels) && json.data.levels.length) {
        levels = json.data.levels;
      }
      if (json?.data?.scoring) scoring = json.data.scoring;
    }
  } catch { /* offline defaults active */ }
  // Guarantee exact 5 fixed vehicles even if backend returns subset or extras
  vehicles = FIXED_VEHICLE_ORDER
    .map((code) => {
      const apiMatch = vehicles.find((v) => v.code === code);
      const base = DEFAULT_VEHICLES.find((d) => d.code === code);
      return apiMatch ? { ...base, ...apiMatch } : base;
    })
    .filter(Boolean);
  selectedGraphics = engine.getRecommendedGraphicsProfile();
  engine.setGraphicsProfile(selectedGraphics);
  render();
  const initialVeh = vehicles.find((v) => v.code === selectedVehicle) || vehicles[2] || vehicles[0];
  const initialLay = layouts.find((l) => l.code === (initialVeh.default_layout_code || 'four_wheeler')) || layouts[0];
  selectedLayout = initialLay.code;
  engine.showVehiclePreview(initialVeh, initialLay);
})();
