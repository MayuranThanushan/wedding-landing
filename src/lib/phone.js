// Phone numbers: country code picker + per-country rules (the same rules are in google/Code.gs).
// Numbers are sent as "+94 771234567" (country code + national number without the leading 0).

/** `re` tests the national number (no leading 0, digits only). Most-used first. */
export const COUNTRIES = [
  { id: 'LK', cc: '94', flag: '🇱🇰', name: 'Sri Lanka', re: /^[1-9]\d{8}$/, eg: '77 123 4567' },
  { id: 'IN', cc: '91', flag: '🇮🇳', name: 'India', re: /^[2-9]\d{9}$/, eg: '98450 12345' },
  { id: 'GB', cc: '44', flag: '🇬🇧', name: 'United Kingdom', re: /^[1-9]\d{8,9}$/, eg: '7400 123456' },
  { id: 'AU', cc: '61', flag: '🇦🇺', name: 'Australia', re: /^[2-478]\d{8}$/, eg: '412 345 678' },
  { id: 'US', cc: '1', flag: '🇺🇸', name: 'USA / Canada', re: /^[2-9]\d{2}[2-9]\d{6}$/, eg: '201 555 0123' },
  { id: 'AE', cc: '971', flag: '🇦🇪', name: 'UAE', re: /^(5\d{8}|[2-9]\d{7})$/, eg: '50 123 4567' },
  { id: 'QA', cc: '974', flag: '🇶🇦', name: 'Qatar', re: /^[3-7]\d{7}$/, eg: '3312 3456' },
  { id: 'SA', cc: '966', flag: '🇸🇦', name: 'Saudi Arabia', re: /^(5\d{8}|1\d{7})$/, eg: '51 234 5678' },
  { id: 'KW', cc: '965', flag: '🇰🇼', name: 'Kuwait', re: /^[569]\d{7}$/, eg: '500 12345' },
  { id: 'OM', cc: '968', flag: '🇴🇲', name: 'Oman', re: /^[279]\d{7}$/, eg: '9212 3456' },
  { id: 'SG', cc: '65', flag: '🇸🇬', name: 'Singapore', re: /^[3689]\d{7}$/, eg: '8123 4567' },
  { id: 'MY', cc: '60', flag: '🇲🇾', name: 'Malaysia', re: /^(1\d{8,9}|[3-9]\d{7,8})$/, eg: '12 345 6789' },
  { id: 'NZ', cc: '64', flag: '🇳🇿', name: 'New Zealand', re: /^[2-9]\d{7,9}$/, eg: '21 123 4567' },
  { id: 'DE', cc: '49', flag: '🇩🇪', name: 'Germany', re: /^[1-9]\d{6,11}$/, eg: '1512 3456789' },
  { id: 'FR', cc: '33', flag: '🇫🇷', name: 'France', re: /^[1-9]\d{8}$/, eg: '6 12 34 56 78' },
  { id: 'CH', cc: '41', flag: '🇨🇭', name: 'Switzerland', re: /^[1-9]\d{8}$/, eg: '78 123 45 67' },
  { id: 'NL', cc: '31', flag: '🇳🇱', name: 'Netherlands', re: /^[1-9]\d{8}$/, eg: '6 12345678' },
  { id: 'XX', cc: '', flag: '🌐', name: 'Other (type +code)', re: null, eg: '+code number' },
];
export const byId = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));
const digits = (s) => String(s || '').replace(/\D/g, '');

/** 1111111, 1234567, 9876543… (7+ in a row) are not real numbers. */
export function isJunk(national) {
  const d = digits(national);
  if (/^(\d)\1+$/.test(d)) return true;
  const up = '01234567890123456789';
  const down = '98765432109876543210';
  return d.length >= 7 && (up.includes(d) || down.includes(d));
}

/** Splits anything a guest might type or paste into { id, national }. */
export function parsePhone(raw, fallbackId = 'LK') {
  const s = String(raw || '').trim();
  let d = digits(s);
  const intl = s.startsWith('+') || d.startsWith('00');
  if (d.startsWith('00')) d = d.slice(2);
  if (intl) {
    // longest country code first (971 before 9…)
    const c = [...COUNTRIES].filter((x) => x.cc).sort((a, b) => b.cc.length - a.cc.length).find((x) => d.startsWith(x.cc));
    if (c) return { id: c.id, national: d.slice(c.cc.length).replace(/^0/, '') };
    return { id: 'XX', national: `+${d}` };
  }
  if (fallbackId === 'XX') return { id: 'XX', national: s };
  // local forms: 0771234567 → LK; 10 digits not starting with 0 → India; 9 digits → LK
  if (fallbackId === 'LK' && d.length === 10 && !d.startsWith('0') && /^[6-9]/.test(d)) return { id: 'IN', national: d };
  return { id: fallbackId, national: d.replace(/^0/, '') };
}

/** true when the number fits the chosen country's rules. */
export function validPhone(id, national) {
  const c = byId[id];
  if (!c) return false;
  if (id === 'XX') {
    const p = parsePhone(national, 'XX');
    if (p.id !== 'XX') return validPhone(p.id, p.national);
    const d = digits(national);
    return String(national).trim().startsWith('+') && d.length >= 8 && d.length <= 15 && !isJunk(d.slice(-9));
  }
  const n = digits(national).replace(/^0/, '');
  return c.re.test(n) && !isJunk(n);
}

/** "+94 771234567" — what we send and store. */
export function fullPhone(id, national) {
  if (id === 'XX') { const p = parsePhone(national, 'XX'); return p.id === 'XX' ? `+${digits(national)}` : fullPhone(p.id, p.national); }
  return `+${byId[id].cc} ${digits(national).replace(/^0/, '')}`;
}

// ---------------------------------------------------------------- email (optional)
export const validEmail = (e) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(String(e).trim());

const DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'live.com', 'yahoo.co.in', 'yahoo.co.uk', 'rediffmail.com'];
function distance(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
/** "ravi@gmial.com" → "ravi@gmail.com" (or null when it looks fine). */
export function emailSuggestion(e) {
  const v = String(e).trim().toLowerCase();
  const at = v.lastIndexOf('@');
  if (at < 1) return null;
  const dom = v.slice(at + 1);
  if (!dom || DOMAINS.includes(dom)) return null;
  const best = DOMAINS.map((d) => [d, distance(dom, d)]).sort((a, b) => a[1] - b[1])[0];
  return best && best[1] > 0 && best[1] <= 2 ? `${v.slice(0, at)}@${best[0]}` : null;
}
