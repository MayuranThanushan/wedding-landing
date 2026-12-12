import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useLang } from '../i18n/index.jsx';
import { LANGS } from '../i18n/strings.js';
import { SITE_URL } from '../config/wedding.js';
import InvitationCard from '../components/InvitationCard.jsx';
import '../styles/invitation.css';
import '../styles/shell.css';
import '../styles/card-print.css';

/**
 * Printable invitation card for families invited in person / by hand.
 * Open /card, choose the language, then Print (or "Save as PDF" to send on WhatsApp).
 */
export default function CardPrint() {
  const { lang, setLang } = useLang();
  const [qr, setQr] = useState('');
  useEffect(() => {
    document.title = 'Invitation card · Gayathiri & Rohit Reddy';
    QRCode.toString(SITE_URL, { type: 'svg', margin: 0, color: { dark: '#5a1d3a', light: '#0000' } }).then(setQr);
  }, []);

  return (
    <div className="inv cp">
      <div className="cp-bar">
        <div className="cp-langs" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l.code} className={l.code === lang ? 'on' : ''} onClick={() => setLang(l.code)}>{l.label}</button>
          ))}
        </div>
        <button className="cp-print" onClick={() => window.print()}>🖨 Print / Save as PDF</button>
        <p className="cp-tip">Tip: in the print window choose paper size <b>A5</b> (or A4), margins <b>None</b>, and turn on <b>Background graphics</b>.</p>
      </div>
      <div className="cp-sheet">
        <InvitationCard printable qrSvg={qr} />
      </div>
    </div>
  );
}
