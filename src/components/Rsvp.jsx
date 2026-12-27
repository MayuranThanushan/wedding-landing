import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n/index.jsx';
import { dict } from '../i18n/pick.js';
import { RSVP } from '../i18n/rsvp.js';
import { contacts, eventById, mainEventId, rsvpBy, finalCountFrom, repliesCloseOn } from '../config/wedding.js';
import { lookupGuest, submitRsvp } from '../lib/api.js';
import { longDate } from '../lib/format.js';
import { downloadIcs } from '../lib/calendar.js';
import { COUNTRIES, byId, parsePhone, validPhone, fullPhone, validEmail, emailSuggestion } from '../lib/phone.js';
import Reveal from './Reveal.jsx';
import Section from './ui/Section.jsx';
import { petalShower } from './shell/PetalRain.jsx';

const SAVED = 'rg-my-rsvp';
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED)); } catch { return null; } };
const keepSaved = (r) => { try { localStorage.setItem(SAVED, JSON.stringify(r)); } catch { /* ignore */ } };
const digits = (s) => String(s || '').replace(/\D/g, '');
const samePhone = (a, b) => digits(a).slice(-9) === digits(b).slice(-9);
/** The invite's WhatsApp link carries the family's number (?p=0771234567) so they don't have to type it. */
const phoneFromLink = () => { try { return new URLSearchParams(window.location.search).get('p') || ''; } catch { return ''; } };
/** The secret code in the family's own link (&k=…): only with it does the site show their family name. */
const keyFromLink = () => { try { return new URLSearchParams(window.location.search).get('k') || ''; } catch { return ''; } };
const colomboToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function Choice({ on, onClick, children, wide, disabled }) {
  return (
    <button type="button" className={`rv-choice ${on ? 'on' : ''} ${wide ? 'wide' : ''}`} aria-pressed={on} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** Call / WhatsApp buttons for the bride's parents — shown wherever the form says "please call us". */
function CallUs({ s }) {
  return (
    <div className="rv-call">
      {contacts.map((c) => (
        <div key={c.name} className="rv-call-row">
          <span>{c.name}</span>
          <a href={`tel:${c.phone.replace(/\s/g, '')}`}>☏ {s.call}</a>
          <a href={`https://wa.me/${digits(c.phone)}`} target="_blank" rel="noreferrer">✆ {s.whatsapp}</a>
        </div>
      ))}
    </div>
  );
}

/**
 * RSVP for invited families only: phone number → we find the family on the guest list (Guests tab; the
 * number must be on the family's row — no name check) → come? → how many (up to their reserved seats)?
 * → food? → send. The WhatsApp invite link carries the number (?p=…), so that family's form opens directly.
 */
export default function Rsvp() {
  const { t, lang } = useLang();
  const s = dict(RSVP, lang);
  const ev = eventById[mainEventId];
  const linkPhone = useRef(phoneFromLink()).current;
  const linkKey = useRef(keyFromLink()).current;
  const today = colomboToday();
  const closed = today >= repliesCloseOn;
  const isFinal = today >= finalCountFrom;
  const saved = useRef(loadSaved()).current;
  const savedFits = saved && saved.family && (!linkPhone || samePhone(linkPhone, saved.phone));

  const [done, setDone] = useState(savedFits ? saved : null);
  const start = useRef(parsePhone(linkPhone || saved?.phone || '')).current;
  const [cc, setCc] = useState(start.id); // country of the phone number
  const [phone, setPhone] = useState(start.national); // the number without the country code
  const [guest, setGuest] = useState(null); // lookup result
  const [notFound, setNotFound] = useState(false);
  const [coming, setComing] = useState(null);
  const [people, setPeople] = useState(0);
  const [food, setFood] = useState(null);
  const [veg, setVeg] = useState(0);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errorCall, setErrorCall] = useState(false); // show the call buttons under the error

  const max = guest?.max ?? 0;
  const vegCount = food === 'veg' ? people : food === 'nonveg' ? 0 : Math.min(veg, people - 1);

  const phoneError = (id, nat) => (validPhone(id, nat) ? '' : id === 'XX' ? s.errPhoneIntl : s.errPhone(byId[id].name));

  /** Typing or pasting "+91 98…" / "0094…" switches the country picker by itself. */
  const typePhone = (v) => {
    setNotFound(false); setError('');
    if (/^\s*(\+|00)/.test(v)) {
      const p = parsePhone(v);
      setCc(p.id);
      setPhone(p.id === 'XX' ? v.replace(/[^\d+\s-]/g, '') : p.national);
    } else setPhone(v.replace(cc === 'XX' ? /[^\d+\s-]/g : /[^\d\s-]/g, ''));
  };

  const findFamily = async (id = cc, nat = phone) => {
    setError(''); setNotFound(false);
    const bad = phoneError(id, nat);
    if (bad) return setError(bad);
    setBusy(true);
    try {
      const g = await lookupGuest(fullPhone(id, nat), '', lang, linkKey);
      if (!g.found) { setNotFound(true); setGuest(null); return; }
      setGuest(g);
      const r = g.reply;
      const n = r?.coming ? Math.min(r.people, g.max) : 0;
      setComing(r ? (r.coming && g.max > 0 ? true : r.coming ? null : false) : null);
      setPeople(n || (g.max === 1 ? 1 : 0));
      setFood(r?.coming && n ? (r.veg >= n ? 'veg' : r.veg === 0 ? 'nonveg' : 'mixed') : null);
      setVeg(r?.veg || 0);
      setEmail(r?.email || '');
    } catch (err) {
      setError(err?.message === 'closed' ? s.closed : s.errSend);
    } finally {
      setBusy(false);
    }
  };

  // Opened from the personal invite link: look the family up straight away (no typing needed).
  useEffect(() => {
    if (linkPhone && !closed && !savedFits && validPhone(start.id, start.national)) findFamily(start.id, start.national);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (e) => {
    e.preventDefault();
    setError(''); setErrorCall(false);
    if (coming === null || (coming && (!people || !food || (food === 'mixed' && !vegCount)))) return setError(s.errStep);
    if (email.trim() && !validEmail(email)) return setError(s.errEmail);
    const reply = { name: '', k: linkKey, phone: fullPhone(cc, phone), email: email.trim(), coming, people: coming ? people : 0, veg: coming ? vegCount : 0, lang };
    setBusy(true);
    try {
      const res = await submitRsvp(reply);
      const mine = { ...reply, k: undefined, family: res.family || guest.family || '' };
      keepSaved(mine);
      setDone(mine);
      if (coming) petalShower();
    } catch (err) {
      const code = err?.message;
      if (code === 'not_found') { setGuest(null); setNotFound(true); }
      else if (code === 'closed') { setError(s.closed); setErrorCall(true); }
      else if (code === 'too_many' || code === 'locked' || code === 'final') {
        const allowed = err.info?.max ?? max;
        setGuest((g) => ({ ...g, max: allowed, locked: code !== 'too_many' || g.locked, final: code === 'final' || g.final }));
        setPeople((p) => Math.min(p, allowed));
        setError(code === 'final' ? s.finalNote : code === 'locked' ? s.lockedNote : s.errTooMany(allowed));
        setErrorCall(true);
      } else setError(s.errSend);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => { setGuest(null); setNotFound(false); setError(''); setPhone(''); };
  const suggestion = email && emailSuggestion(email);

  let body;
  if (closed && !done) {
    body = (
      <div className="rv-notfound" role="status">
        <p>{s.closed}</p>
        <CallUs s={s} />
      </div>
    );
  } else if (done) {
    body = (
      <div className="rv-thanks">
        <div className="rv-thanks-icon" aria-hidden="true">{done.coming ? '❤️' : '🙏'}</div>
        <p className="rv-thanks-text">{done.coming ? s.thanksYes : s.thanksNo}</p>
        {done.family && <p className="rv-family">{done.family}</p>}
        {done.coming && (
          <>
            <p className="rv-summary">{s.summary(done.people, done.veg, done.people - done.veg)}</p>
            <button type="button" className="btn btn-pink rv-big" onClick={() => downloadIcs([ev], t)}>📅 {s.calendar}</button>
            <p className="rv-hint">{s.tableHint}</p>
          </>
        )}
        {!closed && <button type="button" className="rv-link" onClick={() => { const p = parsePhone(done.phone); setDone(null); setCc(p.id); setPhone(p.national); findFamily(p.id, p.national); }}>{s.change}</button>}
      </div>
    );
  } else if (!guest) {
    body = (
      <form className="rv" onSubmit={(e) => { e.preventDefault(); findFamily(); }} noValidate>
        <fieldset className="rv-step">
          <legend>{s.phoneQ}</legend>
          <div className="rv-phone">
            <label className="rv-input rv-cc">
              <span aria-hidden="true">{byId[cc].flag} {byId[cc].cc ? `+${byId[cc].cc}` : '+…'}</span>
              <select value={cc} aria-label={s.countryLabel}
                onChange={(e) => { setCc(e.target.value); setNotFound(false); setError(''); if (e.target.value === 'XX' && phone && !phone.startsWith('+')) setPhone(''); }}>
                {COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.flag} {c.cc ? `+${c.cc}` : ''} {c.name}</option>)}
              </select>
            </label>
            <input className="rv-input" value={phone} onChange={(e) => typePhone(e.target.value)}
              placeholder={byId[cc].eg} aria-label={s.phone} inputMode="tel" autoComplete="tel-national" />
          </div>
          <p className="rv-note">{s.phoneHint}</p>
        </fieldset>
        {notFound && (
          <div className="rv-notfound" role="alert">
            <p>{s.notFound}</p>
            <CallUs s={s} />
          </div>
        )}
        {error && <p className="rv-error" role="alert">{error}</p>}
        <button className="btn btn-pink rv-big rv-send" disabled={busy}>{busy ? s.finding : notFound ? s.tryAgain : s.find}</button>
      </form>
    );
  } else {
    const nums = Array.from({ length: max }, (_, i) => i + 1);
    const lockedLess = guest.locked && max < guest.seats;
    body = (
      <form className="rv" onSubmit={send} noValidate>
        <div className="rv-welcome">
          <p className="rv-family">{guest.family ? s.welcome(guest.family) : s.welcomeAnon}</p>
          <p className="rv-note">{s.reserved(guest.seats)}</p>
          <button type="button" className="rv-link" onClick={reset}>{s.notYou}</button>
        </div>

        <fieldset className="rv-step">
          <legend>{s.q1}</legend>
          <div className="rv-row two">
            <Choice on={coming === true} disabled={max < 1} onClick={() => { setComing(true); if (max === 1) setPeople(1); }}><span aria-hidden="true">✓</span> {s.yes}</Choice>
            <Choice on={coming === false} onClick={() => setComing(false)}><span aria-hidden="true">✕</span> {s.no}</Choice>
          </div>
          {max < 1 && <><p className="rv-note">{guest.final || isFinal ? s.finalNo : s.lockedNo}</p><CallUs s={s} /></>}
        </fieldset>

        {coming && max > 1 && (
          <fieldset className="rv-step">
            <legend>{s.q2}</legend>
            {max <= 9 ? (
              <div className={`rv-row nums ${max > 4 ? 'people' : ''}`}>
                {nums.map((n) => (
                  <Choice key={n} on={people === n} onClick={() => { setPeople(n); if (food === 'mixed' && veg >= n) setVeg(Math.max(1, n - 1)); }}>{n}</Choice>
                ))}
              </div>
            ) : (
              <div className="rv-more">
                <button type="button" onClick={() => setPeople((p) => Math.max(1, p - 1))} aria-label="−">−</button>
                <output>{people || '–'}</output>
                <button type="button" onClick={() => setPeople((p) => Math.min(max, p + 1))} aria-label="+">+</button>
              </div>
            )}
            <p className="rv-note">{lockedLess ? (guest.final || isFinal ? s.finalNote : s.lockedNote) : null}</p>
          </fieldset>
        )}

        {coming && people > 0 && (
          <fieldset className="rv-step">
            <legend>{s.q3}</legend>
            <div className={`rv-row ${people > 1 ? 'three' : 'two'}`}>
              <Choice on={food === 'veg'} onClick={() => setFood('veg')}>🥗 {s.allVeg}</Choice>
              <Choice on={food === 'nonveg'} onClick={() => setFood('nonveg')}>🍗 {s.allNonveg}</Choice>
              {people > 1 && <Choice on={food === 'mixed'} onClick={() => { setFood('mixed'); setVeg(Math.max(1, Math.min(veg || 1, people - 1))); }}>🥗🍗 {s.mixed}</Choice>}
            </div>
            {food === 'mixed' && (
              <div className="rv-sub">
                <p>{s.howManyVeg}</p>
                <div className="rv-row nums">
                  {Array.from({ length: people - 1 }, (_, i) => i + 1).map((n) => (
                    <Choice key={n} on={vegCount === n} onClick={() => setVeg(n)}>{n}</Choice>
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        )}

        {coming && people > 0 && (
          <fieldset className="rv-step">
            <legend>{s.emailQ}</legend>
            <input className="rv-input" type="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} placeholder={s.email} aria-label={s.email} autoComplete="email" inputMode="email" />
            {suggestion && <button type="button" className="rv-link" onClick={() => setEmail(suggestion)}>{s.emailSuggest(suggestion)}</button>}
          </fieldset>
        )}

        {error && <p className="rv-error" role="alert">{error}</p>}
        {error && errorCall && <CallUs s={s} />}
        {coming !== null && (
          <button className="btn btn-pink rv-big rv-send" disabled={busy}>{busy ? s.sending : s.send}</button>
        )}
      </form>
    );
  }

  return (
    <Section id="rsvp" tone="cream" center className="rsvp"
      title={<>{s.title[0]} <em>{s.title[1]}</em></>}
      lead={s.lead(longDate(`${rsvpBy}T12:00:00+05:30`, t.locale, 'Asia/Colombo'))}>
      <Reveal className="rv-card">{body}</Reveal>
      <p className="rv-gifts"><span aria-hidden="true">🙏</span> {t.invite.gifts}</p>
    </Section>
  );
}
