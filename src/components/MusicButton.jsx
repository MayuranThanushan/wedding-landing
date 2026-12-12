import { useEffect, useRef, useState } from 'react';
import { music } from '../config/wedding.js';
import { createMelody, createTrack } from '../lib/melody.js';
import '../styles/music.css';

const PREF = 'music-muted';
const readMuted = () => { try { return localStorage.getItem(PREF) === '1'; } catch { return false; } };
const saveMuted = (m) => { try { localStorage.setItem(PREF, m ? '1' : '0'); } catch { /* private mode */ } };

// ---------------------------------------------------------------------------------------------
// One shared music player for the page. It lives outside React so a tap can start it
// synchronously (inside the click itself), with no wait for a re-render or an effect.
// The synth is built at load time and its audio context is unlocked on the first touch;
// the MP3 (if `music` is set) preloads in the background and is used only once it can play.
// ---------------------------------------------------------------------------------------------
let synth = null;
let track = null;
let trackFailed = false;
let current = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn(!!current?.isPlaying));

if (typeof window !== 'undefined') {
  synth = createMelody();
  if (music) {
    track = createTrack(music, { volume: 0.6 });
    track.ready.then((ok) => { trackFailed = !ok; });
  }
}

/** Starts the music right now (call it from a tap/click handler). Respects a previous mute. */
export function startMusicNow({ force = false } = {}) {
  if (!synth || (!force && readMuted()) || current?.isPlaying) return;
  // The real recording is preferred: play() from the tap starts it as soon as the first data arrives.
  current = track && !trackFailed ? track : synth;
  current.start();
  notify();
}

function stopMusic() {
  current?.stop();
  notify();
}

/**
 * Mute / play button. Music starts on the envelope tap (Envelope calls startMusicNow),
 * or on the first tap anywhere for returning visitors who skip the envelope.
 * `autoplay` is still accepted as a fallback trigger.
 */
export default function MusicButton({ autoplay }) {
  const btn = useRef(null);
  const [on, setOn] = useState(!!current?.isPlaying);
  const [tip, setTip] = useState(false);
  const shownTip = useRef(false);

  useEffect(() => {
    const fn = (playing) => {
      setOn(playing);
      if (playing && !shownTip.current) {
        shownTip.current = true;
        setTip(true);
        setTimeout(() => setTip(false), 3800);
      }
    };
    listeners.add(fn);
    fn(!!current?.isPlaying);
    return () => listeners.delete(fn);
  }, []);

  useEffect(() => { if (autoplay) startMusicNow(); }, [autoplay]);

  // Returning visitors skip the envelope, so start on their first tap anywhere (not on this button).
  useEffect(() => {
    const first = (e) => {
      if (btn.current?.contains(e.target)) return;
      startMusicNow();
    };
    document.addEventListener('pointerdown', first, { once: true });
    return () => document.removeEventListener('pointerdown', first);
  }, []);

  const toggle = () => {
    if (on) { saveMuted(true); setTip(false); stopMusic(); }
    else { saveMuted(false); startMusicNow({ force: true }); }
  };

  return (
    <div className="mb-wrap">
      <button
        ref={btn}
        type="button"
        className={`mb ${on ? 'is-on' : ''}`}
        onClick={toggle}
        aria-pressed={on}
        aria-label={on ? 'Mute music' : 'Play music'}
        title={on ? 'Mute music' : 'Play music'}
      >
        {on ? (
          <span className="mb-bars" aria-hidden="true"><i /><i /><i /><i /></span>
        ) : (
          <svg className="mb-muted" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" />
            <path d="M16 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          </svg>
        )}
      </button>
      <span className={`mb-tip ${tip ? 'is-shown' : ''}`} aria-hidden={!tip}>♪ Our song</span>
    </div>
  );
}
