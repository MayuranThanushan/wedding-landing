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
  if (!res.ok || !data.ok) throw new Error(data.error || 'generic');
  return data;
}

/**
 * Saves (or updates, matched by phone number) one family's reply.
 * { name, phone, email?, coming: boolean, people, veg, lang }
 */
export async function submitRsvp(p) {
  if (DEMO) {
    const d = demo();
    const i = d.rsvps.findIndex((r) => digits(r.phone).slice(-9) === digits(p.phone).slice(-9));
    const row = { ...p, at: new Date().toISOString(), table: i >= 0 ? d.rsvps[i].table : '' };
    if (i >= 0) d.rsvps[i] = row; else d.rsvps.push(row);
    saveDemo(d);
    return delay({ ok: true, updated: i >= 0 });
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

/** Sends one photo to the couple's Google Drive folder. */
export async function uploadPhoto(file, name = '') {
  const data = await shrinkImage(file);
  if (DEMO) { const d = demo(); d.photos += 1; saveDemo(d); return delay({ ok: true }, 700); }
  return post({ action: 'upload', name, data });
}

/** Table finder: [{ name, people, table, mates: [{ name, people }] }] */
export async function findTable(q) {
  if (DEMO) {
    const d = demo(); const low = String(q).toLowerCase(); const qd = digits(q);
    const coming = d.rsvps.filter((r) => r.coming);
    const sample = coming.length ? coming : [
      { name: 'Kumar Family', phone: '0771234567', people: 4, table: '3', coming: true },
      { name: 'Silva Family', phone: '0763334444', people: 2, table: '3', coming: true },
      { name: 'Nadarajah Family', phone: '0778889999', people: 5, table: '7', coming: true },
    ];
    const hits = sample.filter((r) => r.name.toLowerCase().includes(low) || (qd.length >= 6 && digits(r.phone).endsWith(qd.slice(-9))));
    return delay(hits.slice(0, 6).map((r) => ({
      name: r.name, people: r.people, table: r.table || '',
      mates: r.table ? sample.filter((o) => o !== r && o.table === r.table).map((o) => ({ name: o.name, people: o.people })) : [],
    })));
  }
  const res = await fetch(`${URL}?action=table&q=${encodeURIComponent(q)}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'generic');
  return data.results;
}
