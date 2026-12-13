import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useLang } from '../i18n/index.jsx';
import { LANGS } from '../i18n/strings.js';
import { SITE_URL } from '../config/wedding.js';
import InvitationCard from '../components/InvitationCard.jsx';
import { downloadQrPng } from '../lib/qr.js';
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
    document.title = 'Invitation card · Rohit Reddy & Gayathiri';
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
        <div className="cp-btns">
          <button className="cp-print" onClick={() => window.print()}>🖨 Print / Save as PDF</button>
          <button className="cp-print ghost" onClick={() => downloadQrPng(SITE_URL, 'invitation-qr.png')}>⬇ Download QR (PNG)</button>
        </div>
        <p className="cp-tip">Standard invitation size: <b>5 × 7 in</b> (127 × 178 mm). In the print window choose that paper size (or “Save as PDF”), margins <b>None</b>, and turn on <b>Background graphics</b>.</p>
      </div>
      <div className="cp-sheet">
        <InvitationCard printable qrSvg={qr} />
      </div>
    </div>
  );
}
