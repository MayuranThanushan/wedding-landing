import { useRef, useState } from 'react';
import { useLang } from '../../i18n/index.jsx';
import { dict } from '../../i18n/pick.js';
import { photosFrom, photosUntil } from '../../config/wedding.js';
import { uploadPhoto } from '../../lib/api.js';
import { longDate } from '../../lib/format.js';
import { COUNTRIES, byId, parsePhone, validPhone, fullPhone } from '../../lib/phone.js';
import Section from '../ui/Section.jsx';
import Reveal from '../Reveal.jsx';
import '../../styles/photos.css';

const S = {
  en: {
    title: ['Treasured', 'moments'],
    lead: 'If you capture any special moments at the reception, we would love you to share them with us. Thank you!',
    add: 'Add your photos',
    name: 'Your name (optional)',
    phone: 'Your phone number (the one our invitation was sent to)',
    privateNote: 'Your photos come privately to our family; they are not shown to other guests. Please share only photos from the reception.',
    notOpen: (d) => `You can share your photos here from the day of the reception, ${d}.`,
    closed: 'Photo sharing has now closed. Thank you to everyone who shared their memories with us!',
    errPhone: 'Please enter the phone number our invitation was sent to.',
    notFound: 'We couldn’t find this number on our guest list. Please use the number our invitation was sent to.',
    limit: (n) => `Thank you! You have shared the maximum of ${n} photos.`,
    sending: (i, n) => `Sending photo ${i} of ${n}…`,
    done: (n) => `Thank you! ${n} ${n === 1 ? 'photo' : 'photos'} sent.`,
    failed: (n) => `${n} could not be sent. Please try again.`,
    more: 'Add more photos',
  },
  ta: {
    title: ['இனிய', 'நினைவுகள்'],
    lead: 'வரவேற்பு விழாவின் இனிய தருணங்களைப் படம் பிடித்தால், அவற்றை எங்களுடன் பகிர்ந்தால் மிகவும் மகிழ்வோம். நன்றி!',
    add: 'புகைப்படங்களைச் சேர்க்க',
    name: 'உங்கள் பெயர் (விருப்பம்)',
    phone: 'உங்கள் தொலைபேசி எண் (அழைப்பிதழ் அனுப்பப்பட்ட எண்)',
    privateNote: 'உங்கள் புகைப்படங்கள் எங்கள் குடும்பத்திற்கு மட்டுமே வந்து சேரும்; மற்ற விருந்தினர்களுக்குக் காட்டப்படாது. வரவேற்பு விழாவின் புகைப்படங்களை மட்டும் பகிரவும்.',
    notOpen: (d) => `வரவேற்பு நாளான ${d} முதல் இங்கே புகைப்படங்களைப் பகிரலாம்.`,
    closed: 'புகைப்படப் பகிர்வு நிறைவடைந்தது. நினைவுகளைப் பகிர்ந்த அனைவருக்கும் நன்றி!',
    errPhone: 'அழைப்பிதழ் அனுப்பப்பட்ட தொலைபேசி எண்ணை உள்ளிடவும்.',
    notFound: 'இந்த எண் எங்கள் விருந்தினர் பட்டியலில் இல்லை. அழைப்பிதழ் அனுப்பப்பட்ட எண்ணைப் பயன்படுத்தவும்.',
    limit: (n) => `நன்றி! அதிகபட்சமான ${n} புகைப்படங்களைப் பகிர்ந்துவிட்டீர்கள்.`,
    sending: (i, n) => `${n} இல் ${i} அனுப்புகிறது…`,
    done: (n) => `நன்றி! ${n} புகைப்படங்கள் அனுப்பப்பட்டன.`,
    failed: (n) => `${n} அனுப்ப இயலவில்லை. மீண்டும் முயற்சிக்கவும்.`,
    more: 'மேலும் சேர்க்க',
  },
  te: {
    title: ['మధుర', 'జ్ఞాపకాలు'],
    lead: 'రిసెప్షన్‌లోని మధుర క్షణాలను మీరు ఫోటోలు తీస్తే, వాటిని మాతో పంచుకుంటే ఎంతో సంతోషిస్తాము. ధన్యవాదాలు!',
    add: 'ఫోటోలు జోడించండి',
    name: 'మీ పేరు (ఐచ్ఛికం)',
    phone: 'మీ ఫోన్ నంబర్ (ఆహ్వానం పంపిన నంబర్)',
    privateNote: 'మీ ఫోటోలు మా కుటుంబానికి మాత్రమే చేరతాయి; ఇతర అతిథులకు చూపబడవు. దయచేసి రిసెప్షన్ ఫోటోలను మాత్రమే పంచుకోండి.',
    notOpen: (d) => `రిసెప్షన్ రోజు ${d} నుండి ఇక్కడ ఫోటోలు పంచుకోవచ్చు.`,
    closed: 'ఫోటోలు పంచుకునే గడువు ముగిసింది. జ్ఞాపకాలను పంచుకున్న అందరికీ ధన్యవాదాలు!',
    errPhone: 'దయచేసి ఆహ్వానం పంపిన ఫోన్ నంబర్‌ను నమోదు చేయండి.',
    notFound: 'ఈ నంబర్ మా అతిథుల జాబితాలో కనబడలేదు. దయచేసి ఆహ్వానం పంపిన నంబర్‌ను ఉపయోగించండి.',
    limit: (n) => `ధన్యవాదాలు! మీరు గరిష్ఠంగా ${n} ఫోటోలు పంచుకున్నారు.`,
    sending: (i, n) => `${n} లో ${i} పంపుతోంది…`,
    done: (n) => `ధన్యవాదాలు! ${n} ఫోటోలు పంపబడ్డాయి.`,
    failed: (n) => `${n} పంపలేకపోయాము. మళ్ళీ ప్రయత్నించండి.`,
    more: 'మరిన్ని జోడించండి',
  },
};

const colomboToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const savedReply = () => { try { return JSON.parse(localStorage.getItem('rg-my-rsvp')) || {}; } catch { return {}; } };
const linkPhone = () => { try { return new URLSearchParams(window.location.search).get('p') || ''; } catch { return ''; } };

/**
 * Guest photos → the family's PRIVATE Drive folder. Open only from the reception day (photosFrom) until
 * photosUntil, and only for phone numbers on the guest list (filled in from their RSVP / invite link).
 */
export default function Photos() {
  const { t, lang } = useLang();
  const s = dict(S, lang);
  const input = useRef(null);
  const start = useRef(parsePhone(savedReply().phone || linkPhone())).current;
  const [cc, setCc] = useState(start.id);
  const [phone, setPhone] = useState(start.national);
  const [name, setName] = useState(() => savedReply().name || '');
  const [state, setState] = useState({ phase: 'idle', i: 0, n: 0, ok: 0, bad: 0 });
  const [error, setError] = useState('');

  const today = colomboToday();
  const phase = today < photosFrom ? 'before' : today > photosUntil ? 'after' : 'open';

  const pick = () => {
    setError('');
    if (!validPhone(cc, phone)) return setError(s.errPhone);
    input.current?.click();
  };
  const onFiles = async (e) => {
    const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (!files.length) return;
    let ok = 0; let bad = 0;
    for (let i = 0; i < files.length; i += 1) {
      setState({ phase: 'sending', i: i + 1, n: files.length, ok, bad });
      try {
        await uploadPhoto(files[i], { name: name.trim(), phone: fullPhone(cc, phone), lang });
        ok += 1;
      } catch (err) {
        const code = err?.message;
        if (code === 'not_found' || code === 'phone') { setError(s.notFound); bad += files.length - i; break; }
        if (code === 'limit') { setError(s.limit(err.info?.max || 0)); bad += files.length - i; break; }
        if (code === 'not_open' || code === 'closed') { setError(code === 'closed' ? s.closed : s.notOpen(longDate(`${photosFrom}T12:00:00+05:30`, t.locale, 'Asia/Colombo'))); bad += files.length - i; break; }
        bad += 1;
      }
    }
    setState({ phase: 'done', i: files.length, n: files.length, ok, bad });
  };

  const sending = state.phase === 'sending';
  let body;
  if (phase === 'before') body = <p className="ph-note">{s.notOpen(longDate(`${photosFrom}T12:00:00+05:30`, t.locale, 'Asia/Colombo'))}</p>;
  else if (phase === 'after') body = <p className="ph-note">{s.closed}</p>;
  else body = (
    <>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={onFiles} />
      <p className="ph-label">{s.phone}</p>
      <div className="rv-phone ph-phone">
        <label className="rv-input rv-cc">
          <span aria-hidden="true">{byId[cc].flag} {byId[cc].cc ? `+${byId[cc].cc}` : '+…'}</span>
          <select value={cc} aria-label="Country" onChange={(e) => { setCc(e.target.value); setError(''); }}>
            {COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.flag} {c.cc ? `+${c.cc}` : ''} {c.name}</option>)}
          </select>
        </label>
        <input className="rv-input" value={phone} onChange={(e) => { setPhone(e.target.value.replace(/[^\d\s+-]/g, '')); setError(''); }}
          placeholder={byId[cc].eg} aria-label={s.phone} title={s.phone} inputMode="tel" autoComplete="tel-national" />
      </div>
      <input className="ph-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={s.name} aria-label={s.name} />
      <button type="button" className="btn btn-pink ph-add" onClick={pick} disabled={sending}>
        <span aria-hidden="true">📷</span> {state.phase === 'done' ? s.more : s.add}
      </button>
      <p className="ph-private">🔒 {s.privateNote}</p>
      <div className="ph-status" aria-live="polite">
        {sending && (
          <>
            <p>{s.sending(state.i, state.n)}</p>
            <div className="ph-bar"><span style={{ width: `${((state.i - 1) / state.n) * 100}%` }} /></div>
          </>
        )}
        {state.phase === 'done' && state.ok > 0 && <p className="ph-ok">✓ {s.done(state.ok)}</p>}
        {error ? <p className="ph-bad" role="alert">{error}</p> : state.phase === 'done' && state.bad > 0 && <p className="ph-bad">{s.failed(state.bad)}</p>}
      </div>
    </>
  );

  return (
    <Section id="photos" tone="blush" center title={<>{s.title[0]} <em>{s.title[1]}</em></>} lead={s.lead}>
      <Reveal className="ph-card">{body}</Reveal>
    </Section>
  );
}
