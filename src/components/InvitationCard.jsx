import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n/index.jsx';
import { dict, pick } from '../i18n/pick.js';
import { SHELL } from '../i18n/shell.js';
import { eventById, mainEventId, venues } from '../config/wedding.js';
import { eventWhen, fmtDate, ordinal } from '../lib/format.js';
import { downloadIcs, googleCalUrl } from '../lib/calendar.js';
import { LotusRule, Thoranam } from './ui/Ornaments.jsx';
import { BananaLeaves, HangingLamp, LotusPots } from './ui/CardArt.jsx';
import useInView from '../lib/useInView.js';
import '../styles/card.css';

export const directionsLink = (v) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.mapQuery)}`;

function CalendarMenu({ ev }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="cal-menu" ref={ref}>
      <button className="iv-link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>📅 {t.addToCalendar}</button>
      {open && (
        <div className="cal-pop">
          <a href={googleCalUrl(ev, t)} target="_blank" rel="noreferrer">{t.googleCalendar}</a>
          <button onClick={() => { downloadIcs([ev], t, `${ev.id}.ics`); setOpen(false); }}>{t.appleCalendar}</button>
        </div>
      )}
    </div>
  );
}

/**
 * The invitation card from the bride's parents. Used on the website and, with `printable`,
 * on /card for printed or PDF invitations (no buttons; a QR code to the website instead).
 */
export default function InvitationCard({ printable = false, qrSvg = '' }) {
  const { t, lang } = useLang();
  const s = dict(SHELL, lang);
  const i = t.invite;
  const ev = eventById[mainEventId];
  const v = venues[ev.venue];
  const d = (o) => fmtDate(ev.start, t.locale, v.timeZone, { weekday: undefined, day: undefined, month: undefined, year: undefined, ...o });
  const dayNum = +d({ day: 'numeric' });
  const en = lang === 'en';
  const [ref, inView] = useInView({ threshold: 0.08 });

  return (
    <div ref={ref} className={`iv-card ${printable ? 'is-print' : ''} ${printable || inView ? 'is-in' : ''}`}>
      <div className="iv-paper">
        <div className="iv-art" aria-hidden="true">
          <Thoranam className="iv-thoranam" count={17} />
          <BananaLeaves className="iv-leaves tl" />
          <BananaLeaves className="iv-leaves br" />
          <HangingLamp className="iv-lamp a" chain={9} />
          <HangingLamp className="iv-lamp b" chain={5} delay={0.7} />
          <LotusPots className="iv-pots" />
        </div>
        <img className="iv-ganesha" src="/assets/art/ganesha-gold.webp" alt="" aria-hidden="true" />
        <p className="iv-mono" aria-hidden="true">R<i>&amp;</i>G</p>
        <p className="iv-hosts">
          <span>{i.hosts[0]}</span>
          <span className="iv-hosts-amp">&amp;</span>
          <span>{i.hosts[1]}</span>
        </p>
        <p className="iv-request">{i.request}</p>

        <h2 className="iv-couple">
          <span>{i.bride}</span>
          <span className="iv-weds">{i.with}</span>
          <span>{i.groom}</span>
        </h2>

        <LotusRule className="iv-rule" />

        <p className="iv-occasion">{s.reception}</p>
        <div className="iv-date">
          <span className="iv-date-side">{d({ weekday: 'long' })}</span>
          <span className="iv-date-mid">
            <b>{dayNum}{en && <sup>{ordinal(dayNum).slice(-2)}</sup>}</b>
            <span className="nowrap">{d({ month: 'long', year: 'numeric' })}</span>
          </span>
          <span className="iv-date-side">{eventWhen(ev, t).time}</span>
        </div>
        <p className="iv-dinner">{i.dinner}</p>

        <div className="iv-place">
          <p className="iv-hall">{v.hall}</p>
          <p className="iv-floor">{pick(v.floor, lang)}</p>
          <p className="iv-venue"><strong>{v.name}</strong></p>
          <p className="iv-address">{v.address.replace(/, Sri Lanka$/, '')}</p>
        </div>

        {!printable && (
          <div className="iv-actions">
            <CalendarMenu ev={ev} />
            <a className="iv-link" href={directionsLink(v)} target="_blank" rel="noreferrer">➤ {t.directions}</a>
          </div>
        )}

        <LotusRule className="iv-rule small" />
        <p className="iv-closing">{i.closing}</p>
        <p className="iv-sep" aria-hidden="true"><span /><i /><span /></p>
        <p className="iv-note">{i.note}</p>
        <p className="iv-signoff">{i.signoff}</p>
        <p className="iv-signers">{i.signers}</p>
        <p className="iv-gifts">{i.gifts}</p>

        {printable && qrSvg && (
          <div className="iv-qr">
            <div className="iv-qr-code" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <p className="iv-qr-long">{s.cardQr}</p>
            <p className="iv-qr-short">{s.cardQrShort}</p>
          </div>
        )}
      </div>
    </div>
  );
}
