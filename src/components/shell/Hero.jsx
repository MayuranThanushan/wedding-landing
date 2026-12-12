import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../i18n/index.jsx';
import { dict } from '../../i18n/pick.js';
import { SHELL } from '../../i18n/shell.js';
import { eventById, mainEventId } from '../../config/wedding.js';

function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  return { left: s, d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60) };
}

/** Splits a name into letters that write in one after another (CSS: .ltr with --i). */
function Letters({ text, from = 0 }) {
  return (
    <span className="ltrs" aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} className="ltr" aria-hidden="true" style={{ '--i': from + i }}>{ch === ' ' ? ' ' : ch}</span>
      ))}
    </span>
  );
}

/** Moves the photo slightly slower than the page (parallax); the words never fade. */
function useParallax(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = Math.min(window.scrollY, window.innerHeight * 1.2);
        el.style.transform = `translate3d(0, ${(y * 0.28).toFixed(1)}px, 0)`;
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); };
  }, [ref]);
}

/** Full-bleed engagement photo with the invitation words laid over it. */
export default function Hero({ showRsvp }) {
  const { t, lang } = useLang();
  const s = dict(SHELL, lang);
  const ev = eventById[mainEventId];
  const c = useCountdown(new Date(ev.start).getTime());
  const photo = useRef(null);
  useParallax(photo);

  return (
    <section className="hero" id="top">
      <picture className="hero-photo" ref={photo}>
        <source media="(max-width: 700px)" srcSet="/assets/photos/hero-sm.webp" />
        <img src="/assets/photos/hero.webp" alt="Gayathiri and Rohit Reddy" fetchpriority="high" />
      </picture>
      <div className="hero-veil" aria-hidden="true" />

      <div className="hero-top">
        <p className="hero-kicker">{s.heroKicker}</p>
      </div>

      <div className="hero-bottom">
        <h1 className="hero-names">
          <span><Letters text="Gayathiri" /></span>
          <span className="hero-amp">&amp;</span>
          <span><Letters text="Rohit Reddy" from={10} /></span>
        </h1>
        <div className="hero-actions">
          {showRsvp && <a className="btn btn-pink" href="#rsvp">{s.rsvpCta}</a>}
          <a className="btn btn-ghost" href="#invitation">{s.seeInvite}</a>
        </div>
        {c.left > 0 && (
          <p className="hero-count" role="timer">
            <b>{c.d}</b> {t.units.days} · <b>{c.h}</b> {t.units.hours} · <b>{c.m}</b> {t.units.minutes}
          </p>
        )}
      </div>
    </section>
  );
}
