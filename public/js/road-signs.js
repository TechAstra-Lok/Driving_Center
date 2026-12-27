// Crisp inline SVG renderer for Nepal DOTM traffic & road signs.
// Built strictly with createElementNS (zero innerHTML).

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    n.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(n);
  return n;
}

export function createRoadSignSvg(code, size = 128) {
  if (!code) return null;
  const svg = svgEl('svg', {
    viewBox: '0 0 120 120',
    width: size,
    height: size,
    role: 'img',
    'aria-label': `Road sign: ${code.replace(/_/g, ' ')}`,
    class: 'road-sign-svg',
  });

  switch (code) {
    case 'stop': {
      svgEl('polygon', { points: '36,6 84,6 114,36 114,84 84,114 36,114 6,84 6,36', fill: '#dc2626', stroke: '#ffffff', 'stroke-width': '4' }, svg);
      const t = svgEl('text', { x: '60', y: '69', 'text-anchor': 'middle', fill: '#ffffff', 'font-family': 'Plus Jakarta Sans, sans-serif', 'font-size': '26', 'font-weight': '800' }, svg);
      t.textContent = 'STOP';
      break;
    }
    case 'no_entry': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#dc2626', stroke: '#ffffff', 'stroke-width': '3' }, svg);
      svgEl('rect', { x: '22', y: '48', width: '76', height: '24', rx: '3', fill: '#ffffff' }, svg);
      break;
    }
    case 'no_parking': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#1d4ed8', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      const t = svgEl('text', { x: '60', y: '76', 'text-anchor': 'middle', fill: '#ffffff', 'font-family': 'Plus Jakarta Sans, sans-serif', 'font-size': '52', 'font-weight': '700' }, svg);
      t.textContent = 'P';
      svgEl('line', { x1: '24', y1: '24', x2: '96', y2: '96', stroke: '#dc2626', 'stroke-width': '10' }, svg);
      break;
    }
    case 'no_stopping': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#1d4ed8', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      svgEl('line', { x1: '24', y1: '24', x2: '96', y2: '96', stroke: '#dc2626', 'stroke-width': '10' }, svg);
      svgEl('line', { x1: '96', y1: '24', x2: '24', y2: '96', stroke: '#dc2626', 'stroke-width': '10' }, svg);
      break;
    }
    case 'no_uturn': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      svgEl('path', { d: 'M42 84 V48 A18 18 0 0 1 78 48 V70', fill: 'none', stroke: '#111827', 'stroke-width': '8', 'stroke-linecap': 'round' }, svg);
      svgEl('polygon', { points: '78,86 67,66 89,66', fill: '#111827' }, svg);
      svgEl('line', { x1: '24', y1: '24', x2: '96', y2: '96', stroke: '#dc2626', 'stroke-width': '9' }, svg);
      break;
    }
    case 'no_horn': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      svgEl('path', { d: 'M32 62 C44 62 56 54 78 42 V78 C56 66 44 62 32 62 Z', fill: '#111827' }, svg);
      svgEl('circle', { cx: '40', cy: '72', r: '7', fill: 'none', stroke: '#111827', 'stroke-width': '4' }, svg);
      svgEl('rect', { x: '28', y: '56', width: '8', height: '12', rx: '2', fill: '#111827' }, svg);
      svgEl('line', { x1: '24', y1: '24', x2: '96', y2: '96', stroke: '#dc2626', 'stroke-width': '9' }, svg);
      break;
    }
    case 'speed_limit_40': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      const t = svgEl('text', { x: '60', y: '75', 'text-anchor': 'middle', fill: '#111827', 'font-family': 'Plus Jakarta Sans, sans-serif', 'font-size': '44', 'font-weight': '800' }, svg);
      t.textContent = '40';
      break;
    }
    case 'zebra_crossing': {
      svgEl('rect', { x: '8', y: '8', width: '104', height: '104', rx: '10', fill: '#1d4ed8', stroke: '#ffffff', 'stroke-width': '3' }, svg);
      svgEl('polygon', { points: '60,22 98,94 22,94', fill: '#ffffff' }, svg);
      for (const sx of [36, 48, 60, 72, 84]) {
        svgEl('rect', { x: sx - 3, y: '79', width: '6', height: '11', fill: '#111827' }, svg);
      }
      svgEl('circle', { cx: '60', cy: '44', r: '5.5', fill: '#111827' }, svg);
      svgEl('path', { d: 'M60 51 L58 65 L50 78 M58 65 L68 78 M53 56 L66 56', stroke: '#111827', 'stroke-width': '4', fill: 'none', 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 'school_ahead': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '10', 'stroke-linejoin': 'round' }, svg);
      svgEl('circle', { cx: '52', cy: '56', r: '5.5', fill: '#111827' }, svg);
      svgEl('path', { d: 'M52 62 L52 80 L45 94 M52 80 L59 94 M44 70 L61 68', stroke: '#111827', 'stroke-width': '4', fill: 'none', 'stroke-linecap': 'round' }, svg);
      svgEl('circle', { cx: '69', cy: '63', r: '4.5', fill: '#111827' }, svg);
      svgEl('path', { d: 'M69 68 L69 82 L64 94 M69 82 L75 94 M62 74 L76 74', stroke: '#111827', 'stroke-width': '3.5', fill: 'none', 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 'give_way': {
      svgEl('polygon', { points: '8,14 112,14 60,106', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '11', 'stroke-linejoin': 'round' }, svg);
      break;
    }
    case 'roundabout': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('circle', { cx: '60', cy: '72', r: '17', fill: 'none', stroke: '#111827', 'stroke-width': '6', 'stroke-dasharray': '24 12' }, svg);
      svgEl('polygon', { points: '60,48 53,60 67,60', fill: '#111827' }, svg);
      svgEl('polygon', { points: '42,81 54,84 48,72', fill: '#111827' }, svg);
      svgEl('polygon', { points: '78,81 72,72 66,84', fill: '#111827' }, svg);
      break;
    }
    case 'no_overtaking': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      // Red left car
      svgEl('rect', { x: '26', y: '56', width: '28', height: '18', rx: '4', fill: '#dc2626' }, svg);
      svgEl('path', { d: 'M30 56 L35 45 H45 L50 56 Z', fill: '#dc2626' }, svg);
      svgEl('circle', { cx: '32', cy: '75', r: '4', fill: '#dc2626' }, svg);
      svgEl('circle', { cx: '48', cy: '75', r: '4', fill: '#dc2626' }, svg);
      // Black right car
      svgEl('rect', { x: '64', y: '56', width: '28', height: '18', rx: '4', fill: '#111827' }, svg);
      svgEl('path', { d: 'M68 56 L73 45 H83 L88 56 Z', fill: '#111827' }, svg);
      svgEl('circle', { cx: '70', cy: '75', r: '4', fill: '#111827' }, svg);
      svgEl('circle', { cx: '86', cy: '75', r: '4', fill: '#111827' }, svg);
      break;
    }
    case 'steep_hill': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '10', 'stroke-linejoin': 'round' }, svg);
      svgEl('polygon', { points: '28,92 92,92 92,58', fill: '#111827' }, svg);
      svgEl('rect', { x: '44', y: '62', width: '24', height: '10', rx: '2', fill: '#111827', transform: 'rotate(-28 56 67)' }, svg);
      break;
    }
    case 'men_at_work': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '10', 'stroke-linejoin': 'round' }, svg);
      svgEl('circle', { cx: '58', cy: '48', r: '5', fill: '#111827' }, svg);
      svgEl('path', { d: 'M58 54 L52 72 L46 92 M52 72 L60 92 M55 60 L72 68', stroke: '#111827', 'stroke-width': '4.5', fill: 'none', 'stroke-linecap': 'round' }, svg);
      svgEl('polygon', { points: '64,92 84,92 78,76', fill: '#111827' }, svg);
      break;
    }
    case 'no_left_turn': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc2626', 'stroke-width': '11' }, svg);
      svgEl('path', { d: 'M72 86 V54 H44', fill: 'none', stroke: '#111827', 'stroke-width': '9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
      svgEl('polygon', { points: '30,54 48,42 48,66', fill: '#111827' }, svg);
      svgEl('line', { x1: '24', y1: '24', x2: '96', y2: '96', stroke: '#dc2626', 'stroke-width': '9' }, svg);
      break;
    }
    case 'parking_allowed': {
      svgEl('rect', { x: '10', y: '10', width: '100', height: '100', rx: '12', fill: '#1d4ed8', stroke: '#ffffff', 'stroke-width': '4' }, svg);
      const t = svgEl('text', { x: '60', y: '82', 'text-anchor': 'middle', fill: '#ffffff', 'font-family': 'Inter, sans-serif', 'font-size': '66', 'font-weight': '800' }, svg);
      t.textContent = 'P';
      break;
    }
    case 'mandatory_straight': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#003893', stroke: '#ffffff', 'stroke-width': '4' }, svg);
      svgEl('line', { x1: '60', y1: '88', x2: '60', y2: '40', stroke: '#ffffff', 'stroke-width': '11', 'stroke-linecap': 'round' }, svg);
      svgEl('polygon', { points: '60,22 42,46 78,46', fill: '#ffffff' }, svg);
      break;
    }
    case 'mandatory_left': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#003893', stroke: '#ffffff', 'stroke-width': '4' }, svg);
      svgEl('path', { d: 'M78 86 V54 H44', fill: 'none', stroke: '#ffffff', 'stroke-width': '10', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
      svgEl('polygon', { points: '26,54 48,39 48,69', fill: '#ffffff' }, svg);
      break;
    }
    case 'no_right_turn': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '11' }, svg);
      svgEl('path', { d: 'M48 86 V54 H76', fill: 'none', stroke: '#111827', 'stroke-width': '9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
      svgEl('polygon', { points: '90,54 72,42 72,66', fill: '#111827' }, svg);
      svgEl('line', { x1: '24', y1: '24', x2: '96', y2: '96', stroke: '#dc143c', 'stroke-width': '9' }, svg);
      break;
    }
    case 'one_way': {
      svgEl('rect', { x: '24', y: '8', width: '72', height: '104', rx: '8', fill: '#003893', stroke: '#ffffff', 'stroke-width': '3' }, svg);
      svgEl('line', { x1: '60', y1: '92', x2: '60', y2: '44', stroke: '#ffffff', 'stroke-width': '11', 'stroke-linecap': 'round' }, svg);
      svgEl('polygon', { points: '60,22 40,48 80,48', fill: '#ffffff' }, svg);
      break;
    }
    case 't_junction': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('rect', { x: '36', y: '56', width: '48', height: '10', fill: '#111827' }, svg);
      svgEl('rect', { x: '55', y: '60', width: '10', height: '32', fill: '#111827' }, svg);
      break;
    }
    case 'y_junction': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('path', { d: 'M60 92 V68 L42 46 M60 68 L78 46', fill: 'none', stroke: '#111827', 'stroke-width': '9', 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 'crossroad': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('rect', { x: '54', y: '44', width: '12', height: '48', fill: '#111827' }, svg);
      svgEl('rect', { x: '36', y: '62', width: '48', height: '12', fill: '#111827' }, svg);
      break;
    }
    case 'narrow_bridge': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('path', { d: 'M42 94 V72 L48 56 V42 M78 94 V72 L72 56 V42', fill: 'none', stroke: '#111827', 'stroke-width': '6', 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 'slippery_road': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('rect', { x: '44', y: '46', width: '32', height: '16', rx: '4', fill: '#111827' }, svg);
      svgEl('path', { d: 'M46 68 Q38 78 50 86 T44 96 M74 68 Q66 78 78 86 T72 96', fill: 'none', stroke: '#111827', 'stroke-width': '4', 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 'falling_rocks': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('polygon', { points: '26,94 60,44 64,94', fill: '#111827' }, svg);
      svgEl('circle', { cx: '72', cy: '66', r: '5', fill: '#111827' }, svg);
      svgEl('circle', { cx: '80', cy: '80', r: '6', fill: '#111827' }, svg);
      svgEl('circle', { cx: '69', cy: '86', r: '4', fill: '#111827' }, svg);
      break;
    }
    case 'traffic_light_ahead': {
      svgEl('polygon', { points: '60,10 112,104 8,104', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '9', 'stroke-linejoin': 'round' }, svg);
      svgEl('rect', { x: '49', y: '42', width: '22', height: '50', rx: '5', fill: '#111827' }, svg);
      svgEl('circle', { cx: '60', cy: '52', r: '5.5', fill: '#ef4444' }, svg);
      svgEl('circle', { cx: '60', cy: '67', r: '5.5', fill: '#f59e0b' }, svg);
      svgEl('circle', { cx: '60', cy: '82', r: '5.5', fill: '#22c55e' }, svg);
      break;
    }
    case 'hospital': {
      svgEl('rect', { x: '10', y: '10', width: '100', height: '100', rx: '12', fill: '#003893', stroke: '#ffffff', 'stroke-width': '3' }, svg);
      svgEl('rect', { x: '34', y: '24', width: '52', height: '24', rx: '4', fill: '#ffffff' }, svg);
      svgEl('rect', { x: '56', y: '28', width: '8', height: '16', fill: '#dc143c' }, svg);
      svgEl('rect', { x: '52', y: '32', width: '16', height: '8', fill: '#dc143c' }, svg);
      svgEl('rect', { x: '26', y: '64', width: '68', height: '10', rx: '2', fill: '#ffffff' }, svg);
      svgEl('rect', { x: '26', y: '56', width: '10', height: '34', fill: '#ffffff' }, svg);
      svgEl('rect', { x: '84', y: '68', width: '10', height: '22', fill: '#ffffff' }, svg);
      break;
    }
    case 'petrol_pump': {
      svgEl('rect', { x: '10', y: '10', width: '100', height: '100', rx: '12', fill: '#003893', stroke: '#ffffff', 'stroke-width': '3' }, svg);
      svgEl('rect', { x: '34', y: '28', width: '40', height: '62', rx: '4', fill: '#ffffff' }, svg);
      svgEl('rect', { x: '42', y: '36', width: '24', height: '18', rx: '2', fill: '#003893' }, svg);
      svgEl('path', { d: 'M74 42 H86 V74 A6 6 0 0 1 74 74', fill: 'none', stroke: '#ffffff', 'stroke-width': '6', 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 'height_limit_4_4m': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '11' }, svg);
      svgEl('polygon', { points: '60,26 48,14 72,14', fill: '#111827' }, svg);
      svgEl('polygon', { points: '60,94 48,106 72,106', fill: '#111827' }, svg);
      const t = svgEl('text', { x: '60', y: '69', 'text-anchor': 'middle', fill: '#111827', 'font-family': 'Inter, sans-serif', 'font-size': '26', 'font-weight': '800' }, svg);
      t.textContent = '4.4m';
      break;
    }
    case 'width_limit_1_8m': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#dc143c', 'stroke-width': '11' }, svg);
      svgEl('polygon', { points: '28,60 15,48 15,72', fill: '#111827' }, svg);
      svgEl('polygon', { points: '92,60 105,48 105,72', fill: '#111827' }, svg);
      const t = svgEl('text', { x: '60', y: '69', 'text-anchor': 'middle', fill: '#111827', 'font-family': 'Inter, sans-serif', 'font-size': '26', 'font-weight': '800' }, svg);
      t.textContent = '1.8m';
      break;
    }
    case 'speed_limit_end': {
      svgEl('circle', { cx: '60', cy: '60', r: '52', fill: '#ffffff', stroke: '#111827', 'stroke-width': '5' }, svg);
      for (const d of [-10, 0, 10]) {
        svgEl('line', { x1: 28 + d, y1: 92 + d * 0.4, x2: 92 + d * 0.4, y2: 28 + d, stroke: '#111827', 'stroke-width': '5' }, svg);
      }
      break;
    }
    default:
      return null;
  }
  return svg;
}
