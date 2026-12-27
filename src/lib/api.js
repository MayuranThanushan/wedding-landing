// Data layer: a Google Apps Script web app attached to a Google Sheet (see google/Code.gs and SETUP.md).
// Without VITE_APPS_SCRIPT_URL the site runs in demo mode and keeps everything in this browser.

const URL = import.meta.env.VITE_APPS_SCRIPT_URL;
export const DEMO = !URL;

const DEMO_KEY = 'rg-demo-v4';
const delay = (v, ms = 400) => new Promise((r) => setTimeout(() => r(v), ms));
const demo = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || { rsvps: [], photos: 0 }; } catch { return { rsvps: [], photos: 0 }; } };
const saveDemo = (d) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); } catch { /* ignore */ } };
const digits = (s) => String(s || '').replace(/\D/g, '');

async function post(body) {
  // text/plain keeps this a "simple" request, so Apps Script needs no CORS preflight.
  const res = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw Object.assign(new Error(data.error || 'generic'), { info: data });
  return data;
}

// Demo guest list (no backend): any number works as "Demo Family" with 4 seats, except numbers ending in 0000.
const demoGuest = (phone) => {
  const key = digits(phone).slice(-9);
  if (key.length < 8 || key.endsWith('0000')) return null;
  const d = demo();
  const prev = d.rsvps.find((r) => digits(r.phone).slice(-9) === key);
  return {
    found: true, family: 'Demo Family', seats: 4, max: 4, locked: false,
    reply: prev ? { coming: prev.coming, people: prev.people, veg: prev.veg, email: prev.email || '' } : null,
  };
};

/**
 * Step 1: finds the invited family by phone number only (the Guests list in the Sheet).
 * → { found: false } or { found: true, family, seats, max, locked, reply: { coming, people, veg, email } | null }
 * `max` is how many people they may reply with right now (lower than `seats` once increases are locked).
 */
export async function lookupGuest(phone, name, lang, k = '') {
  if (DEMO) { const g = demoGuest(phone); return delay(g ? { ...g, family: k ? g.family : '' } : { found: false }); }
  return post({ action: 'lookup', phone, name, lang, k });
}

/**
 * Step 2: saves the family's reply onto their row. { name, phone, email?, coming: boolean, people, veg, lang }
 * Rejects with error.message 'not_found' | 'too_many' | 'locked' | 'final' | 'closed' (error.info.max = allowed people).
 */
export async function submitRsvp(p) {
  if (DEMO) {
    const g = demoGuest(p.phone);
    if (!g) throw Object.assign(new Error('not_found'), { info: {} });
    if (p.coming && p.people > g.max) throw Object.assign(new Error('too_many'), { info: { max: g.max } });
    const d = demo();
    const i = d.rsvps.findIndex((r) => digits(r.phone).slice(-9) === digits(p.phone).slice(-9));
    const row = { ...p, name: g.family, at: new Date().toISOString(), table: i >= 0 ? d.rsvps[i].table : '' };
    if (i >= 0) d.rsvps[i] = row; else d.rsvps.push(row);
    saveDemo(d);
    return delay({ ok: true, family: p.k ? g.family : '' });
  }
  return post({ action: 'rsvp', ...p });
}

/** Downscales an image in the browser to a JPEG data URL (small upload, no location data). */
export async function shrinkImage(file, max = 1600, quality = 0.82) {
  let src = await createImageBitmap(file).catch(() => null);
  let w; let h;
  if (src) { w = src.width; h = src.height; } else {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = window.URL.createObjectURL(file); });
    w = src.naturalWidth; h = src.naturalHeight;
  }
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

/** Sends one photo to the family's private Drive folder. Only numbers on the guest list are accepted. */
export async function uploadPhoto(file, { name = '', phone = '', lang = 'en' } = {}) {
  const data = await shrinkImage(file);
  if (DEMO) {
    if (digits(phone).endsWith('0000')) { const e = new Error('not_found'); e.info = { error: 'not_found' }; throw e; }
    const d = demo(); d.photos += 1; saveDemo(d); return delay({ ok: true }, 700);
  }
  return post({ action: 'upload', name, phone, lang, data });
}

/** Table finder: [{ name, people, table }] — only the family's own table, never their table-mates. */
export async function findTable(q) {
  if (DEMO) {
    const d = demo(); const low = String(q).toLowerCase(); const qd = digits(q);
    const coming = d.rsvps.filter((r) => r.coming);
    const sample = coming.length ? coming : [
      { name: 'Kumar Family', phone: '0771234567', people: 4, table: '3', coming: true },
      { name: 'Silva Family', phone: '0763334444', people: 2, table: '3', coming: true },
      { name: 'Nadarajah Family', phone: '0778889999', people: 5, table: '7', coming: true },
    ];
    const len = String(q).replace(/[^\p{L}\p{N}]/gu, '').length;
    const nameHit = (n) => (len >= 5 ? n.toLowerCase().includes(low) : n.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(low));
    const hits = sample.filter((r) => nameHit(r.name) || (qd.length >= 6 && digits(r.phone).endsWith(qd.slice(-9))));
    return delay(hits.slice(0, 6).map((r) => ({ name: r.name, people: r.people, table: r.table || '' })));
  }
  const res = await fetch(`${URL}?action=table&q=${encodeURIComponent(q)}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'generic');
  return data.results;
}
