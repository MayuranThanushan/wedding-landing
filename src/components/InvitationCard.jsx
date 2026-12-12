import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n/index.jsx';
import { dict, pick } from '../i18n/pick.js';
import { SHELL } from '../i18n/shell.js';
import { eventById, mainEventId, venues } from '../config/wedding.js';
import { eventWhen, fmtDate, ordinal } from '../lib/format.js';
import { downloadIcs, googleCalUrl } from '../lib/calendar.js';
import { Bell, LotusRule, PaisleyCorner } from './ui/Ornaments.jsx';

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

  return (
    <div className={`iv-card ${printable ? 'is-print' : ''}`}>
      <Bell className="iv-bell l" /><Bell className="iv-bell r" delay={0.6} />
      <div className="iv-paper">
        <PaisleyCorner className="iv-corner bl" /><PaisleyCorner className="iv-corner br" />
        <div className="iv-medallion"><img src="/assets/art/ganesha-pink.webp" alt="Lord Ganesha" /></div>
        <p className="iv-srirastu">{i.srirastu}</p>
        <p className="iv-invocation">{t.invocation}</p>

        <p className="iv-blessing">{i.blessing}</p>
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
        <p className="iv-note">{i.note}</p>
        <p className="iv-signoff">{i.signoff}</p>
        <p className="iv-signers">{i.signers}</p>

        {printable && qrSvg && (
          <div className="iv-qr">
            <div className="iv-qr-code" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <p>{s.cardQr}</p>
          </div>
        )}
      </div>
    </div>
  );
}
