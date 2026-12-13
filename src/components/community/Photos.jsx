import { useRef, useState } from 'react';
import { useLang } from '../../i18n/index.jsx';
import { dict } from '../../i18n/pick.js';
import { photosFolderUrl } from '../../config/wedding.js';
import { uploadPhoto } from '../../lib/api.js';
import Section from '../ui/Section.jsx';
import Reveal from '../Reveal.jsx';
import '../../styles/photos.css';

const S = {
  en: {
    title: ['Treasured', 'moments'],
    lead: 'If you capture any special moments, we would love you to share them with us. Simply tap below to upload your photos. Thank you!',
    add: 'Add your photos',
    name: 'Your name (optional)',
    sending: (i, n) => `Sending photo ${i} of ${n}…`,
    done: (n) => `Thank you! ${n} ${n === 1 ? 'photo' : 'photos'} sent.`,
    failed: (n) => `${n} could not be sent. Please try again.`,
    more: 'Add more photos',
    view: 'View all photos',
    viewAfter: 'See everyone’s photos',
    viewHint: 'Opens our shared Google Drive album in a new tab.',
  },
  ta: {
    title: ['இனிய', 'நினைவுகள்'],
    lead: 'விழாவின் இனிய தருணங்களைப் படம் பிடித்தால், அவற்றைக் காண நாங்கள் மிகவும் மகிழ்வோம். கீழே தொட்டு உங்கள் புகைப்படங்களைத் தேர்ந்தெடுங்கள்; அவை நேராக எங்களுக்கு வந்து சேரும்.',
    add: 'புகைப்படங்களைச் சேர்க்க',
    name: 'உங்கள் பெயர் (விருப்பம்)',
    sending: (i, n) => `${n} இல் ${i} அனுப்புகிறது…`,
    done: (n) => `நன்றி! ${n} புகைப்படங்கள் அனுப்பப்பட்டன.`,
    failed: (n) => `${n} அனுப்ப இயலவில்லை. மீண்டும் முயற்சிக்கவும்.`,
    more: 'மேலும் சேர்க்க',
    view: 'அனைத்து புகைப்படங்களையும் காண',
    viewAfter: 'அனைவரின் புகைப்படங்களையும் காண',
    viewHint: 'எங்கள் Google Drive ஆல்பம் புதிய தாவலில் திறக்கும்.',
  },
  te: {
    title: ['మధుర', 'జ్ఞాపకాలు'],
    lead: 'వేడుకలోని మధుర క్షణాలను మీరు ఫోటోలు తీస్తే, వాటిని చూడటానికి మేము ఎంతో సంతోషిస్తాము. కింద నొక్కి మీ ఫోటోలను ఎంచుకోండి; అవి నేరుగా మాకు చేరతాయి.',
    add: 'ఫోటోలు జోడించండి',
    name: 'మీ పేరు (ఐచ్ఛికం)',
    sending: (i, n) => `${n} లో ${i} పంపుతోంది…`,
    done: (n) => `ధన్యవాదాలు! ${n} ఫోటోలు పంపబడ్డాయి.`,
    failed: (n) => `${n} పంపలేకపోయాము. మళ్ళీ ప్రయత్నించండి.`,
    more: 'మరిన్ని జోడించండి',
    view: 'అన్ని ఫోటోలు చూడండి',
    viewAfter: 'అందరి ఫోటోలు చూడండి',
    viewHint: 'మా Google Drive ఆల్బమ్ కొత్త ట్యాబ్‌లో తెరుచుకుంటుంది.',
  },
};

/** One big button: pick photos → they upload one by one to the couple's Google Drive folder. */
export default function Photos() {
  const { lang } = useLang();
  const s = dict(S, lang);
  const input = useRef(null);
  const [name, setName] = useState(() => { try { return JSON.parse(localStorage.getItem('rg-my-rsvp'))?.name || ''; } catch { return ''; } });
  const [state, setState] = useState({ phase: 'idle', i: 0, n: 0, ok: 0, bad: 0 });
  const [folder, setFolder] = useState(photosFolderUrl);

  const pick = () => input.current?.click();
  const onFiles = async (e) => {
    const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (!files.length) return;
    let ok = 0; let bad = 0;
    for (let i = 0; i < files.length; i += 1) {
      setState({ phase: 'sending', i: i + 1, n: files.length, ok, bad });
      try {
        const res = await uploadPhoto(files[i], name.trim());
        if (res?.folder) setFolder((f) => f || res.folder);
        ok += 1;
      } catch { bad += 1; }
    }
    setState({ phase: 'done', i: files.length, n: files.length, ok, bad });
  };

  const sending = state.phase === 'sending';
  return (
    <Section id="photos" tone="blush" center title={<>{s.title[0]} <em>{s.title[1]}</em></>} lead={s.lead}>
      <Reveal className="ph-card">
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={onFiles} />
        <input className="ph-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={s.name} aria-label={s.name} />
        <button type="button" className="btn btn-pink ph-add" onClick={pick} disabled={sending}>
          <span aria-hidden="true">📷</span> {state.phase === 'done' ? s.more : s.add}
        </button>
        <div className="ph-status" aria-live="polite">
          {sending && (
            <>
              <p>{s.sending(state.i, state.n)}</p>
              <div className="ph-bar"><span style={{ width: `${((state.i - 1) / state.n) * 100}%` }} /></div>
            </>
          )}
          {state.phase === 'done' && state.ok > 0 && <p className="ph-ok">✓ {s.done(state.ok)}</p>}
          {state.phase === 'done' && state.bad > 0 && <p className="ph-bad">{s.failed(state.bad)}</p>}
        </div>
        {folder && state.phase === 'done' && state.ok > 0 ? (
          <div className="ph-after">
            <a className="btn btn-ghost ph-open" href={folder} target="_blank" rel="noreferrer">🖼 {s.viewAfter} ↗</a>
            <small>{s.viewHint}</small>
          </div>
        ) : folder && <a className="ph-view" href={folder} target="_blank" rel="noreferrer">🖼 {s.view}</a>}
      </Reveal>
    </Section>
  );
}
