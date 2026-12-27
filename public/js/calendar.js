// Verified Bikram Sambat (BS) <-> Gregorian (AD) Calendar Utility
// Uses BS_CALENDAR_DATA exported from the installed `nepali-date-converter` package.
// Zero ad-hoc month arithmetic — anchored to Asia/Kathmandu (UTC+05:45).

import { BS_CALENDAR_DATA } from './bs-data.js';

export const NEPAL_TZ = 'Asia/Kathmandu';
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_NE = ['आइतबार', 'सोमबार', 'मंगलबार', 'बुधबार', 'बिहीबार', 'शुक्रबार', 'शनिबार'];
const NE_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

const MS_PER_DAY = 86400000;
const [EP_Y, EP_M, EP_D] = BS_CALENDAR_DATA.epochAD.split('-').map(Number);
const EPOCH_UTC_MS = Date.UTC(EP_Y, EP_M - 1, EP_D);

const YEAR_OFFSETS = {};
let _running = 0;
let _totalDays = 0;
for (let y = BS_CALENDAR_DATA.minYear; y <= BS_CALENDAR_DATA.maxYear; y++) {
  YEAR_OFFSETS[y] = _running;
  const sum = BS_CALENDAR_DATA.days[String(y)].reduce((a, b) => a + b, 0);
  _running += sum;
}
_totalDays = _running;

export function toNepaliDigits(input) {
  return String(input).replace(/[0-9]/g, (d) => NE_DIGITS[Number(d)]);
}

export function getNepalTodayAD() {
  // Intl with en-CA returns YYYY-MM-DD in Asia/Kathmandu reliably without UTC drift.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: NEPAL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getNepalTimeString(lang = 'en') {
  const formatted = new Intl.DateTimeFormat(lang === 'ne' ? 'en-GB' : 'en-GB', {
    timeZone: NEPAL_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date());
  return lang === 'ne' ? toNepaliDigits(formatted) : formatted;
}

export function adToBS(adIso) {
  const parts = String(adIso || '').slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error('Invalid AD date format (expected YYYY-MM-DD)');
  }
  const [y, m, d] = parts;
  const targetUtc = Date.UTC(y, m - 1, d);
  let remaining = Math.round((targetUtc - EPOCH_UTC_MS) / MS_PER_DAY);
  if (remaining < 0 || remaining >= _totalDays) {
    throw new Error(`Date ${adIso} is outside verified BS range (${BS_CALENDAR_DATA.minYear}-${BS_CALENDAR_DATA.maxYear})`);
  }

  let bsYear = BS_CALENDAR_DATA.minYear;
  for (let yr = BS_CALENDAR_DATA.minYear; yr <= BS_CALENDAR_DATA.maxYear; yr++) {
    const len = BS_CALENDAR_DATA.days[String(yr)].reduce((a, b) => a + b, 0);
    if (remaining < len) {
      bsYear = yr;
      break;
    }
    remaining -= len;
  }

  let bsMonth = 1;
  let bsDay = 1;
  const lens = BS_CALENDAR_DATA.days[String(bsYear)];
  for (let i = 0; i < 12; i++) {
    if (remaining < lens[i]) {
      bsMonth = i + 1;
      bsDay = remaining + 1;
      break;
    }
    remaining -= lens[i];
  }

  const wd = new Date(targetUtc).getUTCDay();
  const bsIso = `${bsYear}-${String(bsMonth).padStart(2, '0')}-${String(bsDay).padStart(2, '0')}`;
  const monthEn = BS_CALENDAR_DATA.monthsEn[bsMonth - 1];
  const monthNe = BS_CALENDAR_DATA.monthsNe[bsMonth - 1];
  return {
    ad: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    bs: bsIso,
    year: bsYear,
    month: bsMonth,
    day: bsDay,
    monthEn,
    monthNe,
    weekdayEn: WEEKDAYS_EN[wd],
    weekdayNe: WEEKDAYS_NE[wd],
    formattedEn: `${bsDay} ${monthEn} ${bsYear} BS`,
    formattedNe: `${toNepaliDigits(bsDay)} ${monthNe} ${toNepaliDigits(bsYear)}`,
  };
}

export function bsToAD(bsIso) {
  const parts = String(bsIso || '').slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error('Invalid BS date format (expected YYYY-MM-DD)');
  }
  const [bsYear, bsMonth, bsDay] = parts;
  const lens = BS_CALENDAR_DATA.days[String(bsYear)];
  if (!lens) throw new Error(`BS year ${bsYear} out of verified range`);
  if (bsMonth < 1 || bsMonth > 12) throw new Error('BS month must be 1–12');
  if (bsDay < 1 || bsDay > lens[bsMonth - 1]) {
    throw new Error(`BS month ${bsYear}-${bsMonth} only has ${lens[bsMonth - 1]} days`);
  }
  let offset = YEAR_OFFSETS[bsYear];
  for (let i = 0; i < bsMonth - 1; i++) offset += lens[i];
  offset += bsDay - 1;
  const adDate = new Date(EPOCH_UTC_MS + offset * MS_PER_DAY);
  const adIso = `${adDate.getUTCFullYear()}-${String(adDate.getUTCMonth() + 1).padStart(2, '0')}-${String(adDate.getUTCDate()).padStart(2, '0')}`;
  return adToBS(adIso);
}

export function formatDualDate(adIso, lang = 'en') {
  try {
    const info = adToBS(adIso);
    if (lang === 'ne') {
      return `नेपाली मिति: ${info.formattedNe} (${info.ad})`;
    }
    return `${info.formattedEn} (${info.ad})`;
  } catch {
    return adIso || '';
  }
}

export function getBSYearRange() {
  return { min: BS_CALENDAR_DATA.minYear, max: BS_CALENDAR_DATA.maxYear, monthsEn: BS_CALENDAR_DATA.monthsEn, monthsNe: BS_CALENDAR_DATA.monthsNe, days: BS_CALENDAR_DATA.days };
}
