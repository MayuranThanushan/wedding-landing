import { useEffect, useState } from 'react';
import { events as ALL_EVENTS, mainEventId } from '../config/wedding.js';
import Envelope from '../components/Envelope.jsx';
import NavBar from '../components/shell/NavBar.jsx';
import Hero from '../components/shell/Hero.jsx';
import LiveNow from '../components/shell/LiveNow.jsx';
import InviteText from '../components/InviteText.jsx';
import Venues from '../components/Venues.jsx';
import Rsvp from '../components/Rsvp.jsx';
import Photos from '../components/community/Photos.jsx';
import Contact from '../components/Contact.jsx';
import MusicButton from '../components/MusicButton.jsx';
import PetalRain, { petalShower } from '../components/shell/PetalRain.jsx';
import '../styles/invitation.css';
import '../styles/shell.css';
import '../styles/motion.css';

const SECTIONS = ['invitation', 'venues', 'rsvp', 'photos'];
const RECEPTION = ALL_EVENTS.filter((e) => e.id === mainEventId);

/** One shared link for every guest: envelope → photo hero → card → venue → RSVP → photos → contacts. */
export default function Invitation() {
  const [opened, setOpened] = useState(() => {
    try { return sessionStorage.getItem('opened') === '1'; } catch { return false; }
  });
  const [playing, setPlaying] = useState(false);

  const handleOpen = () => {
    setPlaying(true);
    setTimeout(petalShower, 1500);
    try { sessionStorage.setItem('opened', '1'); } catch { /* ignore */ }
  };

  useEffect(() => {
    document.body.style.overflow = opened ? '' : 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [opened]);

  // Reminder links end in #rsvp or #photos: once the envelope is open, go straight to that section.
  useEffect(() => {
    if (!opened) return undefined;
    const id = window.location.hash.slice(1);
    if (!SECTIONS.includes(id)) return undefined;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    return () => clearTimeout(t);
  }, [opened]);

  return (
    <div className={`inv ${opened ? 'is-opened' : ''}`}>
      {!opened && <Envelope onOpenStart={handleOpen} onDone={() => setOpened(true)} />}
      <PetalRain />
      {opened && <NavBar sections={SECTIONS} />}
      <MusicButton autoplay={playing} />
      <LiveNow events={RECEPTION} />
      <main>
        <Hero showRsvp />
        <InviteText />
        <Venues events={RECEPTION} />
        <Rsvp />
        <Photos />
      </main>
      <Contact />
    </div>
  );
}
