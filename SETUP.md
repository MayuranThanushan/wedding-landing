# Going live: step by step

The website needs **no server and no database**. One Google account does everything:

| What                                              | Where it lives                                                |
| ------------------------------------------------- | ------------------------------------------------------------- |
| RSVP replies (name, phone, people, veg / non-veg) | A **Google Sheet**: open it any time, or download it as Excel |
| Reminder emails (1 week and 1 day before)         | Sent automatically by the Sheet, from your Gmail              |
| Guests' photos                                    | A **Google Drive folder**                                     |
| Table numbers for the venue QR                    | The **Table** column in the Sheet                             |

You do **not** need a Gmail app password. The Sheet sends emails as your Google account.

Allow about 20 minutes. Use the Google account that should own the guest list and photos (for example `rohitgayathiri1803@gmail.com`).

---

## 1. Create the Sheet and paste the script

1. Go to https://sheets.new (signed in to that Google account). Name it **Reception RSVPs**.
2. Click **Extensions → Apps Script**. A code editor opens in a new tab.
3. Delete everything in the editor. Open [google/Code.gs](google/Code.gs) from this project, copy all of it, and paste it in.
4. Click **💾 Save**.
5. On the left click **⚙ Project Settings**, set **Time zone** to **(GMT+05:30) Colombo**, and save.

## 2. Run the one-time setup

1. Back in the editor, choose **setup** in the function list at the top, then click **▶ Run**.
2. Google asks for permission. Click **Review permissions**, choose your account, then **Advanced → Go to (unsafe) → Allow**.
   - "Unsafe" only means Google hasn't reviewed this small script. It is yours and only touches this Sheet, your Drive folder and your Gmail.
3. When it finishes:
   - **Sheet:** has an **RSVPs** tab and a **Summary** tab with totals.
   - **Drive:** has a folder **Rohit & Gayathiri – Reception photos**. Its link is in **Summary → Photos folder**.
   - **Email:** you'll get an email for every new RSVP, at the Google account you ran setup with.

## 3. Publish the script as a web app

1. Click **Deploy → New deployment**.
2. Click the ⚙ next to "Select type" and choose **Web app**.
3. Fill in:
   - **Description:** `Wedding site`
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**
4. Click **Deploy** and copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`.

> If you change the script later, use **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. That keeps the same URL.

## 4. Connect the website (Vercel)

In Vercel, open the project, then **Settings → Environment Variables**. Add these for _Production_ and _Preview_:

| Name                   | Value                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_APPS_SCRIPT_URL` | the Web app URL from step 3                                                                                                                                                                |
| `VITE_PHOTOS_URL`      | the Drive folder link from **Summary → Photos folder**. _Optional:_ after a guest uploads, the site shows "See everyone's photos" using the link the script sends back, even without this. |
| `VITE_SITE_URL`        | `https://rohit-gayathiri.vercel.app` (or your own domain)                                                                                                                                  |

Then go to **Deployments → ⋯ → Redeploy**.

- **Node.js:** set to 22.x by the project. If Vercel asks, choose 22.x under **Settings → Build & Deployment**.
- **Old variables:** remove the Supabase, Gmail and cron variables from earlier versions; they're no longer used.

## 5. Test it (5 minutes)

1. Open the site on your phone and tap the envelope. Music and petals start.
2. RSVP as a test family: **Yes → 3 people → Some of each → 2 vegetarian**, with your name and phone.
3. Check the Sheet: a new row appears in **RSVPs**, and you get a "New RSVP" email.
4. In **Treasured moments**, add one photo. It appears in the Drive folder within a few seconds, and a **See everyone's photos** button appears that opens the folder.
5. In the Sheet, type `1` in that row's **Table** column. Open `…/tables` on the site, type the test name, and you should see Table 1.
6. In Apps Script, run **testReminder** once to see what the reminder email looks like. Then run **checkReminders**. It sends nothing. Under **Execution log** it shows whether the daily trigger is on, how many days are left, your remaining Gmail quota, and how many guests are waiting for each reminder.
7. Delete the test row.

## 6. Send the invitation

Everyone gets the **same link**: `https://rohit-gayathiri.vercel.app`

A WhatsApp message you can copy:

> 🌸 With the blessings of our elders, we warmly invite you to the reception of our daughter **Gayathiri** and **Rohit Reddy**
> 📅 Saturday, 20 February 2027 · 6.15 PM onwards
> 📍 The Liberty Ballroom, 2nd Floor, Ramada by Wyndham, Colombo 03
> Please open the invitation and tap _RSVP_ to let us know: https://rohit-gayathiri.vercel.app
> — Mr. & Mrs. Mayuran

Replies show up in the Sheet as they come in. **File → Download → Microsoft Excel** gives you an Excel copy at any time.

## 7. QR codes, printed cards and poster

| What                                                                | Page to open                                                                          | Ready-made QR file (always the same link)                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Invitation card, **5 × 7 in** (127 × 178 mm), with a QR to the site | `https://rohit-gayathiri.vercel.app/card` → choose language → **Print / Save as PDF** | `https://rohit-gayathiri.vercel.app/assets/qr/invitation-qr.png` (also `.svg`) |
| "Find your table" A4 poster for the entrance                        | `https://rohit-gayathiri.vercel.app/poster` → **Print this poster**                   | `https://rohit-gayathiri.vercel.app/assets/qr/tables-qr.png` (also `.svg`)     |

- Each page also has a **⬇ Download QR (PNG)** button that makes a 1600 px PNG on the spot. Use that if you move to your own domain (set `VITE_SITE_URL` first), because the ready-made files above point to `rohit-gayathiri.vercel.app`.
- For a printer: send the PDF from **Save as PDF** with paper size 5 × 7 in, margins **None**, **Background graphics** on. Ask for 300 gsm textured / handmade-look card stock.

## 8. Before the reception

1. **About a week before:** fill the **Table** column for every family marked **Coming = Yes**. **Summary** shows how many guests still have no table.
2. **Print the poster:** open `https://rohit-gayathiri.vercel.app/poster` and click **Print**. Place it at the entrance. Guests scan it, type their name, and see their own table number (never other families' names).
3. **Caterer:** **Summary** shows total guests and the vegetarian and non-vegetarian counts.
4. **Reminder emails:** sent automatically at about 9 AM (Colombo time) to guests who gave an email. The first goes out in the last week (7–2 days before) and the second on the day before or the day itself. Each guest gets each email at most once, even if a day is missed or someone RSVPs late. Gmail allows about 100 emails a day. For guests without email, filter the Sheet by **Coming = Yes** and send a WhatsApp reminder.

---

### If something goes wrong

| Problem                       | Fix                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| RSVP says "didn't go through" | Check `VITE_APPS_SCRIPT_URL` in Vercel, check that the deployment has **Who has access: Anyone**, then redeploy the site.      |
| No row appears in the Sheet   | Run **setup** again, then redeploy the web app as a **New version** (step 3 note).                                             |
| Photos don't arrive           | Check that **Summary → Photos folder** has a link. Very large videos aren't supported; photos only.                            |
| Reminders didn't send         | In Apps Script, open **Triggers** (⏰ icon) and check there's a daily `sendReminders` trigger. Running **setup** recreates it. Run **checkReminders** and read the Execution log. |
| The same family replied twice | Replies are matched by phone number, so a second reply from the same phone updates their row.                                  |
