import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { SITE_URL } from '../config/wedding.js';
import '../styles/poster.css';

/** Printable A4 "Find your table" poster with the QR code for /tables. Open /poster and print. */
export default function Poster() {
  const url = `${SITE_URL}/tables`;
  const [svg, setSvg] = useState('');
  useEffect(() => {
    document.title = 'Table finder poster';
    QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#5a1d3a', light: '#ffffff' } }).then(setSvg);
  }, [url]);
  return (
    <div className="pst">
      <button className="pst-print" onClick={() => window.print()}>🖨 Print this poster</button>
      <div className="pst-page">
        <img className="pst-ganesha" src="/assets/art/ganesha-pink.webp" alt="" />
        <p className="pst-kicker">Welcome to the wedding reception of</p>
        <h1 className="pst-names">Gayathiri <i>&amp;</i> Rohit Reddy</h1>
        <p className="pst-date">Saturday, 20th February 2027 · The Liberty Ballroom, 2nd Floor · Ramada by Wyndham, Colombo</p>
        <h2 className="pst-title">Find your table</h2>
        <div className="pst-qr" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="pst-how">Scan with your phone camera and type your name</p>
        <p className="pst-how ta" lang="ta">கேமராவால் ஸ்கேன் செய்து உங்கள் பெயரைத் தட்டச்சு செய்யுங்கள்</p>
        <p className="pst-how te" lang="te">కెమెరాతో స్కాన్ చేసి మీ పేరు టైప్ చేయండి</p>
        <p className="pst-url">{url.replace(/^https?:\/\//, '')}</p>
      </div>
    </div>
  );
}
