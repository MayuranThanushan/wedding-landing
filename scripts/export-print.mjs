// =====================================================================
// High-resolution print files for the invitation card (5 × 7 in) and the table poster (A4).
//
//   npm run build && npm run export:print            → 600 DPI (default)
//   npm run build && npm run export:print -- 1200    → 1200 DPI (very large files)
//
// Output in ./print-files/ (not committed):
//   card-5x7-<lang>.pdf            vector PDF (text and art stay razor sharp at any size)
//   card-5x7-<lang>-<dpi>dpi.png   full-page image, DPI tagged in the file
//   card-5x7-<lang>-<dpi>dpi.pdf   that image as a PDF: prints exactly as rendered (what most print shops prefer)
//   poster-A4-*.{pdf,png}          the same for the "Find your table" poster (English)
//
// Needs Google Chrome (or Edge) installed. It starts `vite preview` itself.
// =====================================================================
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { crc32 } from 'node:zlib';

const DPI = Number(process.argv[2]) || 600;
const OUT = resolve('print-files');
const PORT = 4321;
const BASE = `http://127.0.0.1:${PORT}`;
const CSS_DPI = 96; // 1 CSS inch = 96 CSS px

const CHROMES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const CHROME = CHROMES.find(existsSync);
if (!CHROME) throw new Error('Chrome or Edge not found.');
if (!existsSync('dist/index.html')) throw new Error('Run `npm run build` first.');
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- servers
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const debugPort = 9500 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'rg-print-'))}`,
  '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
const stop = () => { try { chrome.kill(); } catch {} try { server.kill(); } catch {} };
process.on('exit', stop);

for (let i = 0; ; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch {}
  if (i > 60) throw new Error('vite preview did not start');
  await sleep(250);
}
let target;
for (let i = 0; !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find((t) => t.type === 'page'); } catch {}
  if (i > 60) throw new Error('Chrome did not start');
  await sleep(250);
}

// ---------------------------------------------------------------- DevTools protocol
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
});
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
await send('Page.enable');
await send('Emulation.setEmulatedMedia', { media: 'print' });

async function open(url, lang, wIn, hIn, scale) {
  await send('Emulation.setDeviceMetricsOverride', { width: Math.round(wIn * CSS_DPI), height: Math.round(hIn * CSS_DPI), deviceScaleFactor: scale, mobile: false });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('lang',${JSON.stringify(lang)})}catch(e){}` });
  await send('Page.navigate', { url });
  await sleep(1500);
  // wait for web fonts, images and the QR code
  await send('Runtime.evaluate', {
    expression: `Promise.all([document.fonts.ready, ...[...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))]).then(() => new Promise(r => setTimeout(r, 1200)))`,
    awaitPromise: true,
  });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
}

/** Adds a pHYs chunk so printers and editors read the PNG at the right DPI (physical size). */
function tagDpi(png, dpi) {
  const ppm = Math.round(dpi / 0.0254);
  const data = Buffer.alloc(9); data.writeUInt32BE(ppm, 0); data.writeUInt32BE(ppm, 4); data[8] = 1;
  const type = Buffer.from('pHYs');
  const chunk = Buffer.concat([Buffer.alloc(4), type, data, Buffer.alloc(4)]);
  chunk.writeUInt32BE(9, 0);
  chunk.writeUInt32BE(crc32(Buffer.concat([type, data])), 17);
  const ihdrEnd = 8 + 8 + 13 + 4; // signature + IHDR header + data + crc
  return Buffer.concat([png.subarray(0, ihdrEnd), chunk, png.subarray(ihdrEnd)]);
}

async function exportPiece({ url, lang, name, wIn, hIn }) {
  // 1) vector PDF
  await open(url, lang, wIn, hIn, 1);
  const pdf = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  writeFileSync(join(OUT, `${name}.pdf`), Buffer.from(pdf.data, 'base64'));

  // 2) full-resolution PNG
  const scale = DPI / CSS_DPI;
  await open(url, lang, wIn, hIn, scale);
  const shot = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true, fromSurface: true,
    clip: { x: 0, y: 0, width: wIn * CSS_DPI, height: hIn * CSS_DPI, scale: 1 },
  });
  const pngPath = join(OUT, `${name}-${DPI}dpi.png`);
  writeFileSync(pngPath, tagDpi(Buffer.from(shot.data, 'base64'), DPI));

  // 3) that PNG as a one-page PDF at exact trim size
  const html = `<!doctype html><style>@page{size:${wIn}in ${hIn}in;margin:0}html,body{margin:0}img{display:block;width:${wIn}in;height:${hIn}in}</style><img src="${BASE}/__print/${encodeURIComponent(`${name}-${DPI}dpi.png`)}">`;
  writeFileSync(join('dist', '__print.html'), html);
  mkdirSync(join('dist', '__print'), { recursive: true });
  writeFileSync(join('dist', '__print', `${name}-${DPI}dpi.png`), readFileSync(pngPath));
  await send('Emulation.setDeviceMetricsOverride', { width: Math.round(wIn * CSS_DPI), height: Math.round(hIn * CSS_DPI), deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${BASE}/__print.html` });
  await send('Runtime.evaluate', { expression: `new Promise(r => { const i = document.images[0]; i.complete ? r() : (i.onload = r); })`, awaitPromise: true });
  const flat = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  writeFileSync(join(OUT, `${name}-${DPI}dpi.pdf`), Buffer.from(flat.data, 'base64'));

  const px = `${Math.round(wIn * DPI)} × ${Math.round(hIn * DPI)} px`;
  console.log(`✓ ${name}  (${px} at ${DPI} DPI)`);
}

try {
  for (const lang of ['en', 'ta', 'te']) {
    await exportPiece({ url: `${BASE}/card`, lang, name: `card-5x7-${lang}`, wIn: 5, hIn: 7 });
  }
  await exportPiece({ url: `${BASE}/poster`, lang: 'en', name: 'poster-A4', wIn: 210 / 25.4, hIn: 297 / 25.4 });
  console.log(`\nFiles are in ${OUT}`);
} finally {
  ws.close(); stop();
  process.exit(0);
}
