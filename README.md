# Rohit Reddy & Gayathiri — Wedding reception site

> **Going live? Follow [SETUP.md](SETUP.md) step by step.**

A React + Vite site on Vercel, hosted at https://rohit-gayathiri.vercel.app. There is no server and no database: RSVPs, reminder emails and guest photos run through one Google Sheet and its Apps Script ([google/Code.gs](google/Code.gs)).

| URL | What it is |
| --- | --- |
| `/` | The invitation, one link for every guest. Envelope (music and petals) → photo hero → invitation card from the bride's parents → venue and map → simple RSVP → share photos → contacts |
| `/tables` | "Find your table", opened from the QR poster at the venue. Shows the guest's table and who else is at it |
| `/poster` | Printable A4 poster with that QR code |
| `/engagement/` | The engagement site, kept as a keepsake |

## Editing content

- **Date, time, hall, floor, contacts:** [src/config/wedding.js](src/config/wedding.js)
- **Invitation wording** (English, Tamil, Telugu): `invite` in [src/i18n/strings.js](src/i18n/strings.js)
- **RSVP wording:** [src/i18n/rsvp.js](src/i18n/rsvp.js)
- **Other page text:** [src/i18n/shell.js](src/i18n/shell.js)
- **Translations:** the Tamil and Telugu text needs a native speaker to proof-read it.
- **Hero photo:** `public/assets/photos/hero.webp` (desktop) and `hero-sm.webp` (phones)
- **Music:** an original nadaswaram and thavil piece is generated in the browser and starts when the envelope is tapped. To use your own song, put a file you have the rights to at `public/assets/music/the-rose.mp3`, or change `music` in the config.
- **Reminder email text:** `reminderHtml_` in [google/Code.gs](google/Code.gs). Redeploy the script as a new version after changing it.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Without `VITE_APPS_SCRIPT_URL` the site runs in **demo mode**: replies and photos are only kept in your browser, and `/tables` shows sample tables. Put the variables in `.env.local` (git ignores it) to test against the real Sheet.

> On the office network, Node needs the Windows certificate store:
> `$env:NODE_OPTIONS="--use-system-ca"; npm install`

## Environment variables

| Name | What |
| --- | --- |
| `VITE_APPS_SCRIPT_URL` | The Apps Script web app URL (SETUP step 3) |
| `VITE_PHOTOS_URL` | The Google Drive photos folder link (for the "View all photos" button) |
| `VITE_SITE_URL` | The public site address (used for the QR poster) |

None of these are secret: the web app only accepts RSVPs and photos, and answers table lookups.
