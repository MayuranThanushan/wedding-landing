import { useState } from 'react';
import { useLang } from '../i18n/index.jsx';
import { dict } from '../i18n/pick.js';
import { RSVP } from '../i18n/rsvp.js';
import { eventById, mainEventId, rsvpBy } from '../config/wedding.js';
import { submitRsvp } from '../lib/api.js';
import { longDate } from '../lib/format.js';
import { downloadIcs } from '../lib/calendar.js';
import Reveal from './Reveal.jsx';
import Section from './ui/Section.jsx';
import { petalShower } from './shell/PetalRain.jsx';

const SAVED = 'rg-my-rsvp';
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED)); } catch { return null; } };
const keepSaved = (r) => { try { localStorage.setItem(SAVED, JSON.stringify(r)); } catch { /* ignore */ } };

function Choice({ on, onClick, children, wide }) {
  return (
    <button type="button" className={`rv-choice ${on ? 'on' : ''} ${wide ? 'wide' : ''}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

/** Simple, big-button RSVP for the reception: come? → how many? → food? → name & phone → send. */
export default function Rsvp() {
  const { t, lang } = useLang();
  const s = dict(RSVP, lang);
  const ev = eventById[mainEventId];
  const saved = loadSaved();

  const [done, setDone] = useState(saved);
  const [coming, setComing] = useState(saved ? saved.coming : null);
  const [people, setPeople] = useState(saved?.people || 0);
  const [moreOpen, setMoreOpen] = useState((saved?.people || 0) > 8);
  const [food, setFood] = useState(saved ? (saved.veg === saved.people ? 'veg' : saved.veg === 0 ? 'nonveg' : 'mixed') : null);
  const [veg, setVeg] = useState(saved?.veg || 0);
  const [name, setName] = useState(saved?.name || '');
  const [phone, setPhone] = useState(saved?.phone || '');
  const [email, setEmail] = useState(saved?.email || '');
  const [showEmail, setShowEmail] = useState(!!saved?.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const vegCount = food === 'veg' ? people : food === 'nonveg' ? 0 : Math.min(veg, people - 1);

  const send = async (e) => {
    e.preventDefault();
    setError('');
    if (coming === null || (coming && (!people || !food || (food === 'mixed' && !vegCount)))) return setError(s.errStep);
    if (!name.trim()) return setError(s.errName);
    if (phone.replace(/\D/g, '').length < 8) return setError(s.errPhone);
    const reply = { name: name.trim(), phone: phone.trim(), email: email.trim(), coming, people: coming ? people : 0, veg: coming ? vegCount : 0, lang };
    setBusy(true);
    try {
      await submitRsvp(reply);
      keepSaved(reply);
      setDone(reply);
      if (coming) petalShower();
    } catch {
      setError(s.errSend);
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (done) {
    body = (
      <div className="rv-thanks">
        <div className="rv-thanks-icon" aria-hidden="true">{done.coming ? '❤️' : '🙏'}</div>
        <p className="rv-thanks-text">{done.coming ? s.thanksYes : s.thanksNo}</p>
        {done.coming && (
          <>
            <p className="rv-summary">{s.summary(done.people, done.veg, done.people - done.veg)}</p>
            <button type="button" className="btn btn-pink rv-big" onClick={() => downloadIcs([ev], t)}>📅 {s.calendar}</button>
            <p className="rv-hint">{s.tableHint}</p>
          </>
        )}
        <button type="button" className="rv-link" onClick={() => setDone(null)}>{s.change}</button>
      </div>
    );
  } else {
    body = (
      <form className="rv" onSubmit={send} noValidate>
        <fieldset className="rv-step">
          <legend>{s.q1}</legend>
          <div className="rv-row two">
            <Choice on={coming === true} onClick={() => setComing(true)}><span aria-hidden="true">✓</span> {s.yes}</Choice>
            <Choice on={coming === false} onClick={() => setComing(false)}><span aria-hidden="true">✕</span> {s.no}</Choice>
          </div>
        </fieldset>

        {coming && (
          <fieldset className="rv-step">
            <legend>{s.q2}</legend>
            <div className="rv-row nums people">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <Choice key={n} on={people === n} onClick={() => { setPeople(n); setMoreOpen(false); if (food === 'mixed' && veg >= n) setVeg(Math.max(1, n - 1)); }}>{n}</Choice>
              ))}
              <Choice on={moreOpen} onClick={() => { setMoreOpen(true); if (people < 9) setPeople(9); }}>{s.more}</Choice>
            </div>
            {moreOpen && (
              <div className="rv-more">
                <button type="button" onClick={() => setPeople((p) => Math.max(9, p - 1))} aria-label="−">−</button>
                <output>{people}</output>
                <button type="button" onClick={() => setPeople((p) => Math.min(30, p + 1))} aria-label="+">+</button>
              </div>
            )}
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
                  {Array.from({ length: Math.min(people - 1, 12) }, (_, i) => i + 1).map((n) => (
                    <Choice key={n} on={vegCount === n} onClick={() => setVeg(n)}>{n}</Choice>
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        )}

        {coming !== null && (
          <fieldset className="rv-step">
            <legend>{s.q4}</legend>
            <input className="rv-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={s.name} aria-label={s.name} autoComplete="name" />
            <input className="rv-input" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, ''))} placeholder={s.phone} aria-label={s.phone} inputMode="tel" autoComplete="tel" />
            {showEmail
              ? <input className="rv-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={s.email} aria-label={s.email} autoComplete="email" />
              : <button type="button" className="rv-link" onClick={() => setShowEmail(true)}>{s.addEmail}</button>}
          </fieldset>
        )}

        {error && <p className="rv-error" role="alert">{error}</p>}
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
