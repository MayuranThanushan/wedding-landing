// =====================================================================
// Everything the couple may want to change lives in this file.
// Event `id`s are stored in the database (invites.events / rsvps.attending),
// so don't rename an id after invites have been sent — change the labels instead.
// Times are local to the venue (India and Sri Lanka are both UTC+05:30).
// =====================================================================

export const SITE_URL = import.meta.env?.VITE_SITE_URL || 'https://rohit-gayathiri.vercel.app';

export const couple = {
  groom: { short: 'Rohit Reddy', full: 'Rohit Sreenivas Reddy' },
  bride: { short: 'Gayathiri', full: 'Gayathiri Mayuran' },
  hashtag: '',
};

export const venues = {
  ballari: {
    name: 'Venue to be announced',
    address: 'Ballari, Karnataka, India',
    mapQuery: 'Ballari, Karnataka, India',
    timeZone: 'Asia/Kolkata',
    notes: '',
    photo: '/assets/venues/ballari.webp',
    photoCaption: 'Ballari at dusk, from the fort',
  },
  colombo: {
    name: 'Ramada by Wyndham',
    hall: 'The Liberty Ballroom',
    floor: { en: '2nd Floor', ta: '2வது மாடி', te: '2వ అంతస్తు' },
    address: '30 Sir Mohamed Macan Markar Mawatha, Colombo 03, Sri Lanka',
    mapQuery: 'Ramada by Wyndham Colombo',
    timeZone: 'Asia/Colombo',
    notes: '',
    photo: '/assets/venues/colombo.webp',
    photoCaption: 'Ramada by Wyndham, Colombo',
  },
};

// `timeTbc: true` shows "Morning / Evening · time to be confirmed" instead of the exact time.
// The start/end below are still used for calendar entries, so update them once confirmed.
export const events = [
  {
    id: 'bride-haldi',
    icon: '🌼',
    start: '2027-02-12T09:00:00+05:30',
    end: '2027-02-12T12:00:00+05:30',
    part: 'morning',
    timeTbc: true,
    venue: 'ballari',
    dressCode: { en: 'Shades of yellow', ta: 'மஞ்சள் நிற உடை', te: 'పసుపు రంగు దుస్తులు' },
  },
  {
    id: 'mehendi',
    icon: '🌿',
    start: '2027-02-12T17:30:00+05:30',
    end: '2027-02-12T21:30:00+05:30',
    part: 'evening',
    timeTbc: true,
    venue: 'ballari',
    dressCode: { en: 'Shades of green', ta: 'பச்சை நிற உடை', te: 'ఆకుపచ్చ రంగు దుస్తులు' },
  },
  {
    id: 'groom-haldi',
    icon: '🌻',
    start: '2027-02-13T09:00:00+05:30',
    end: '2027-02-13T12:00:00+05:30',
    part: 'morning',
    timeTbc: true,
    venue: 'ballari',
    dressCode: { en: 'Shades of yellow', ta: 'மஞ்சள் நிற உடை', te: 'పసుపు రంగు దుస్తులు' },
  },
  {
    id: 'reception-india',
    icon: '🥂',
    start: '2027-02-13T18:30:00+05:30',
    end: '2027-02-13T22:30:00+05:30',
    part: 'evening',
    timeTbc: true,
    venue: 'ballari',
    dressCode: null,
  },
  {
    id: 'wedding',
    icon: '🪔',
    start: '2027-02-14T08:00:00+05:30',
    end: '2027-02-14T12:30:00+05:30',
    part: 'morning',
    timeTbc: true,
    venue: 'ballari',
    dressCode: { en: 'Traditional attire', ta: 'பாரம்பரிய உடை', te: 'సాంప్రదాయ దుస్తులు' },
  },
  {
    id: 'reception-colombo',
    featured: true,
    icon: '✨',
    start: '2027-02-20T18:15:00+05:30',
    end: '2027-02-20T23:00:00+05:30',
    part: 'evening',
    timeTbc: false,
    // Shown instead of a start–end range.
    timeLabel: { en: '6.15 PM onwards', ta: 'மாலை 6.15 மணி முதல்', te: 'సాయంత్రం 6.15 నుండి' },
    venue: 'colombo',
    dressCode: null,
  },
];

// The event the whole site focuses on (hero date, countdown, RSVP, calendar).
export const mainEventId = 'reception-colombo';

// Shown on the RSVP form; set to null to hide.
export const rsvpBy = '2027-01-20'; // shown as a polite "kindly reply by"; replies are still accepted after it
// Keep in step with FINAL_COUNT_FROM / REPLIES_CLOSE_ON in google/Code.gs (Sri Lanka dates):
export const finalCountFrom = '2027-02-17'; // from here online replies can only reduce or cancel
export const repliesCloseOn = '2027-02-20'; // from here the online form is closed ("please call us")

// Shown in the contact section and on the RSVP. Fill in the real numbers before sending invites.
export const contacts = [
  { name: 'Mr. Alagaratnam Mayuran', role: { en: 'Father of the bride', ta: 'மணமகளின் தந்தை', te: 'వధువు తండ్రి' }, phone: '+94 77 758 3206' },
  { name: 'Mrs. Jayanthi Mayuran', role: { en: 'Mother of the bride', ta: 'மணமகளின் தாய்', te: 'వధువు తల్లి' }, phone: '+94 77 365 2081' },
];

// Drop a licensed track into /public/assets/music and set the path — the button hides while null.
export const music = '/assets/music/gowri-kalyanam.mp3'; // festive wedding song; set to null to use the built-in melody

export const eventById = Object.fromEntries(events.map((e) => [e.id, e]));


// Guest photo uploads (Sri Lanka dates; keep in step with PHOTOS_FROM / PHOTOS_UNTIL in google/Code.gs).
// Photos go to a PRIVATE Drive folder; the site never links to it.
export const photosFrom = '2027-02-20';
export const photosUntil = '2027-03-31';
