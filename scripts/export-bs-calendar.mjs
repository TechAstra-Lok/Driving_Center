import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import NepaliDate, { dateConfigMap } from 'nepali-date-converter';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const MONTHS_EN = [
  'Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Aswin',
  'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
];

const MONTHS_NE = [
  'बैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज',
  'कार्तिक', 'मंसिर', 'पुष', 'माघ', 'फागुन', 'चैत',
];

// Build epoch: 2000-01-01 BS -> exact AD date from nepali-date-converter
const epochND = new NepaliDate(2000, 0, 1);
const epochAD = epochND.toJsDate();
const epochISO = `${epochAD.getFullYear()}-${String(epochAD.getMonth() + 1).padStart(2, '0')}-${String(epochAD.getDate()).padStart(2, '0')}`;

const years = Object.keys(dateConfigMap)
  .map(Number)
  .sort((a, b) => a - b);

const monthMap = {};
for (const year of years) {
  const cfg = dateConfigMap[year];
  const lens = MONTHS_EN.map((m) => {
    const val = cfg[m];
    if (typeof val !== 'number') {
      throw new Error(`Missing month length for ${year} ${m}`);
    }
    return val;
  });
  monthMap[String(year)] = lens;
}

const payload = {
  source: 'nepali-date-converter',
  minYear: years[0],
  maxYear: years[years.length - 1],
  epochBS: '2000-01-01',
  epochAD: epochISO,
  monthsEn: MONTHS_EN,
  monthsNe: MONTHS_NE,
  days: monthMap,
};

// Write backend JSON table
const backendDataDir = path.join(rootDir, 'backend', 'data');
fs.mkdirSync(backendDataDir, { recursive: true });
fs.writeFileSync(
  path.join(backendDataDir, 'bs_calendar_table.json'),
  JSON.stringify(payload, null, 2),
  'utf8'
);

// Write frontend ES module (zero bundler issues on standalone pages)
const publicJsDir = path.join(rootDir, 'public', 'js');
fs.mkdirSync(publicJsDir, { recursive: true });
fs.writeFileSync(
  path.join(publicJsDir, 'bs-data.js'),
  `// Auto-generated from installed nepali-date-converter package via scripts/export-bs-calendar.mjs\n// Do not hand-edit month lengths.\nexport const BS_CALENDAR_DATA = ${JSON.stringify(payload)};\n`,
  'utf8'
);

// Sanity-check several reference dates across nepali-date-converter
const checks = [
  '2000-01-01',
  '2020-04-13',
  '2024-04-13',
  '2026-12-27',
  '2027-01-01',
  '2030-05-15',
];
for (const iso of checks) {
  const [y, m, d] = iso.split('-').map(Number);
  const nd = new NepaliDate(new Date(y, m - 1, d, 12, 0, 0));
  const bs = nd.getBS();
  console.log(`CHECK AD ${iso} -> BS ${bs.year}-${String(bs.month + 1).padStart(2, '0')}-${String(bs.date).padStart(2, '0')} (${MONTHS_EN[bs.month]})`);
}
console.log(`Exported BS table for ${years[0]}-${years[years.length - 1]} BS (epoch ${epochISO})`);
