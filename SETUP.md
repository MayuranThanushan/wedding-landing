# Going live: step by step

The website needs **no server and no database**. One Google account does everything:

| What                                              | Where it lives                                                |
| ------------------------------------------------- | ------------------------------------------------------------- |
| Guest list, seats per family, who was sent the invite, who replied | A **Google Sheet** (**Guests** tab): open it any time, or download it as Excel |
| RSVP replies (people, veg / non-veg)              | Written onto the family's row in **Guests**                   |
| Tables and free seats                             | The **Tables** tab                                            |
| Three reminders to guests (16 Jan, 17 Feb, 21 Feb) | WhatsApp: tap-to-send links in the Sheet. Email: sent automatically from **mayuranthanushan@gmail.com** |
| One summary email to you each evening             | Sent automatically by the Sheet                               |
| Guests' photos                                    | A **private** Google Drive folder (one subfolder per family) and the **Photos** tab |

You do **not** need a Gmail app password. The Sheet sends emails as your Google account.

Allow about 20 minutes. Use **mayuranthanushan@gmail.com**: the Sheet and its script must belong to this account, because Gmail sends the reminders as whichever account runs the script. If it runs as any other account, the script refuses to send and `checkReminders` says so. The address is `SENDER_EMAIL` at the top of Code.gs.

---

## Already live? Switch over without touching your replies

Do these in order. Until step 5 the live site keeps working exactly as it does now. The script you paste in the editor isn't used by the site until you deploy a new version.

1. **Back up:** in the Sheet, **File → Make a copy**.
2. **Paste the new script:** **Extensions → Apps Script**, replace all the code with the new [google/Code.gs](google/Code.gs), and click **💾 Save**. Don't deploy yet.
3. **Run `setup`.** It adds the **Guests**, **Tables** and **Unmatched** tabs.
   - It never touches the **RSVPs** tab.
   - Your old **Summary** tab is kept, renamed **Old summary**.
   - If a tab with one of the new names already exists with other content, setup stops and changes nothing.
4. **Run `importOldRsvps`** (also in the **Reception** menu as **Copy replies from the old RSVPs tab**).
   - It copies every family from RSVPs into Guests, with their reply, table and email.
   - **Seats** is set to the number of people they replied with, **Sent** is ticked, and **Notes** says "check seats".
   - The RSVPs tab is only read. You can run the import as often as you like: there are no duplicates, and a newer reply is never overwritten by an older one.
   - Then check **Seats** and the **Family** names, and add the families who haven't replied yet.
5. **Switch:**
   - Run **importOldRsvps** once more, to catch replies that came in meanwhile.
   - Then **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. The web address stays the same.
   - **Right after that,** deploy the new website to Vercel. Always this order: script first, then website. The new website can't talk to the old script.
6. Run **checkReminders** and look at the Execution log.

**During the switch:**
- A guest with the old page still open can still reply. If their number and name are on the list, the reply is saved on their family's row.
- If not, the reply goes to **Unmatched**, with the people, food and email they tried to send. Nothing is lost.
- You can delete the RSVPs tab later, once you've checked Guests.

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
   - **Sheet:** has **Guests**, **Tables**, **Unmatched** and **Summary** tabs, and a **Reception** menu (reload the Sheet once to see it).
   - **Drive:** has a **private** folder **Rohit & Gayathiri – Reception photos**. Its link is at the bottom of **Summary** (only you can open it).
   - **Email:** each evening around 8 PM you'll get one summary email listing new replies, changes and unknown numbers. It goes to the Google account you ran setup with, and only on days with something new.

## 2b. Fill in the guest list and tables

Only families on the **Guests** list can RSVP. The website finds them by phone number and lets them reply for **at most their seats**.

**Guests tab:** one row per family. You fill only these columns:

| Column     | What to type                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Family** | How the family should be greeted, e.g. `Kumar Family` or `Mr. & Mrs. Silva`. Shown to the guest as "Welcome, Kumar Family!" and used in the WhatsApp invite and reminder email. Anything in brackets is left out of greetings, so you can keep notes there: `Kumar Family (Ravi, Priya)`. |
| **Phone**  | The number you'll send the invite to. Add other family members' numbers with commas (`077 123 4567, 071 765 4321`) so any of them can reply. Write numbers outside Sri Lanka with the country code (`+91 98765 43210`). |
| **Seats**  | How many people the family is invited as. Left empty means 2.                                                                                       |
| **Table**  | Optional now, or later. Pick from the dropdown.                                                                                                    |
| **Notes**  | Anything for yourself.                                                                                                                             |

The other columns fill themselves: **WhatsApp** (a tap-to-send link for the invite, then each reminder; see section 8), **Status**, and everything from **Coming** onwards (the reply). The three **WA …** boxes at the end are yours to tick after sending each WhatsApp reminder. If a family answers by phone call, type `Yes` / `No`, **People**, **Veg** and **Non-veg** yourself.

**Tables tab:** setup adds tables 1–20 with 10 seats each. Change them to your real tables. You can use names like `Head table` too. **Used** counts confirmed people, plus the full seats of families who haven't replied yet (their seats are held). **Free** turns red if a table goes over.

If you pick a table in **Guests** that hasn't enough free seats for that family, the Sheet puts the old value back and tells you how many seats are free. For a family bigger than one table, type something like `3 + 4` by hand. The Sheet doesn't check that.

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
| `VITE_SITE_URL`        | `https://rohit-gayathiri.vercel.app` (or your own domain)                                                                                                                                  |

Then go to **Deployments → ⋯ → Redeploy**.

- **Node.js:** set to 22.x by the project. If Vercel asks, choose 22.x under **Settings → Build & Deployment**.
- **Old variables:** remove the Supabase, Gmail and cron variables from earlier versions; they're no longer used.

## 5. Test it (5 minutes)

1. Open the site on your phone and tap the envelope. Music and petals start.
2. In **Guests**, add a test row: `Test Family`, your own phone number, Seats `3`.
3. On the site, RSVP with your number. It should greet **Test Family** and offer 1–3 people. Choose **Yes → 3 people → Some of each → 2 vegetarian**.
4. Check the row: **Status** turns green **Coming** and the reply columns are filled. Use **Reception → Email me today's summary now** to see the summary email.
5. RSVP once more with a number that's not on the list. The site shows "We couldn't find this number" with your call buttons, and the number appears in the **Unmatched** tab.
6. **Treasured moments** (photo sharing) only opens on the reception day, so before then it shows "You can share your photos here from the day of the reception". To test it early, set `PHOTOS_FROM` in Code.gs and `photosFrom` in `src/config/wedding.js` to today, upload one photo with a number from your guest list, check it lands in that family's subfolder and the **Photos** tab, then set both dates back.
7. In the Sheet, pick table `1` in that row's **Table** column. Open `…/tables` on the site, type the test name, and you should see Table 1.
8. In Apps Script, run **testReminder**. It sends one sample reminder (Thanushan & Family, 3 guests, table 5) to mayuranthanushan@gmail.com. **testReminderOnePerson** shows the wording for a single guest, and **testThankYou** sends the thank-you. **previewWhatsApp** writes all four WhatsApp messages to the Execution log (nothing is sent). Then run **checkReminders**. It sends nothing. Under **Execution log** it shows which account sends, whether the daily trigger is on, how many days are left, your remaining Gmail quota, and how many families each reminder still has to reach.
9. Delete the test row and the Unmatched row.

## 6. Send the invitations (WhatsApp, from the Sheet)

1. In **Guests**, click a family's **WhatsApp ↗** link. WhatsApp opens with your invitation message, starting "Dear *Family*". Its link already has their phone number in it, so they don't have to type it. They see their seats when they open the RSVP. To send the plain site link instead, set `INVITE_LINK_WITH_PHONE = false` at the top of the invite section in Code.gs.
2. Press send, then tick that row's **Sent** box. **Status** goes from red **Not sent** to amber **Sent – no reply**, then green **Coming** or grey **Not coming** when they answer.
3. Filter or sort by **Status** to see who still needs the invite and who to follow up. **Summary** shows, in families and in seats: invites sent, coming (with veg / non-veg), not coming, no reply yet, and how many of the hall's 175 seats (`VENUE_SEATS`) are still free to fill. It updates by itself; to redraw it after changing Code.gs, use **Reception → Rebuild the Summary tab**.

If you change a family's name, phone or seats, the link updates by itself. **Reception → Refresh WhatsApp links** rebuilds them all.

The general link `https://rohit-gayathiri.vercel.app` (and the card's QR) still works: guests type their phone number, and only numbers on the list can reply.

**Rules guests see:**

- **Seats:** they can choose up to their seats. A "Need more seats? Please call us" note is shown under the choice.
- **From 30 January 2027:** families who already replied can reduce or cancel, but not add people (they're asked to call you). Families who haven't replied can still reply for their full seats, because their seats were held for them. The date is `LOCK_INCREASES_FROM` at the top of Code.gs.
- **From 17 February 2027 (final count for the caterer):** online replies can only reduce or cancel. Families who never replied can only answer "Not coming"; to come, they call you. Families marked "Not coming" can't switch online.
- **From 20 February 2027 (the reception day):** the online form is closed and shows "please call us" with your numbers. Change a reply by hand in the Sheet if someone calls.
- These dates are `FINAL_COUNT_FROM` and `REPLIES_CLOSE_ON` in Code.gs, and `finalCountFrom` / `repliesCloseOn` in `src/config/wedding.js`. Keep both places the same.
- **Phone number is checked:** guests pick their country code (Sri Lanka is the default; pasting `+91 …` switches it by itself), and the number must fit that country's format. Junk like `1111111111` or `1234567890` is refused. The Sheet checks it again.
- **Email is optional but checked:** it must look like `name@gmail.com`, and typos like `gmial.com` get a "Did you mean…?" fix. If a bad email still reaches the Sheet, the reply is saved without it.
- **Matched by phone number only:** if the number is in a family's **Phone** cell, that family's form opens. Names are never checked, because people spell them in too many ways.
- **The invite link opens the form directly:** the WhatsApp link carries the family's number and a secret code (`/?p=0771234567&k=…`), so tapping it shows "Welcome, Kumar Family!" straight away, with nothing to type.
- **The family name is shown only with that code.** Someone who types a number on the site sees "We found your invitation!" instead, so guessing numbers doesn't reveal who is invited or their email. The code is made from the number and a random secret stored in the script (`INVITE_SECRET` in Project Settings → Script properties). Never change or delete it: that would make every link sent so far show the plain greeting. Links you sent before this change have no code, so those families see the plain greeting until they get a reminder link.
- **If the number isn't on the list:** the guest sees "please contact us" with the parents' call and WhatsApp buttons.
- **What you see:** the attempt appears in **Unmatched** and in the evening email, with the reply they tried to send. Call them, then add the number to that family's **Phone** cell (after a comma).

Replies show up in the Sheet as they come in. **File → Download → Microsoft Excel** gives you an Excel copy at any time.

## 7. QR codes, printed cards and poster

| What                                                                | Page to open                                                                          | Ready-made QR file (always the same link)                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Invitation card, **5 × 7 in** (127 × 178 mm), with a QR to the site | `https://rohit-gayathiri.vercel.app/card` → choose language → **Print / Save as PDF** | `https://rohit-gayathiri.vercel.app/assets/qr/invitation-qr.png` (also `.svg`) |
| "Find your table" A4 poster for the entrance                        | `https://rohit-gayathiri.vercel.app/poster` → **Print this poster**                   | `https://rohit-gayathiri.vercel.app/assets/qr/tables-qr.png` (also `.svg`)     |

- Each page also has a **⬇ Download QR (PNG)** button that makes a 1600 px PNG on the spot. Use that if you move to your own domain (set `VITE_SITE_URL` first), because the ready-made files above point to `rohit-gayathiri.vercel.app`.
- For a printer: send the PDF from **Save as PDF** with paper size 5 × 7 in, margins **None**, **Background graphics** on. Ask for 300 gsm textured / handmade-look card stock.

## 8. Before the reception

1. **Tables:** fill the **Table** column (you can start any time, even before families reply). **Tables** shows used and free seats per table. If a family's reply makes a table go over, it turns red and is listed in the evening email.
2. **Print the poster:** open `https://rohit-gayathiri.vercel.app/poster` and click **Print**. Place it at the entrance. Guests scan it, type their family name or phone number, and see their own table number (never other families' names).
   - Searching needs **5 or more letters** to match part of a name. **3–4 letters** only find an exact whole word (`Rao`), so a short guess like `kum` lists nobody.
   - Phone numbers work from 6 digits, in any form (`077 123`, `0771234567`, `+94 77…`).
3. **Caterer:** **Summary** shows total guests coming and the vegetarian and non-vegetarian counts.
4. **Reminders.** There are three, and each goes by **WhatsApp** (you tap to send) and, where the guest gave one, by **email** (automatic):

   | | When | Who | WhatsApp | Email |
   | --- | --- | --- | --- | --- |
   | **1. Please reply** | from Sat **16 Jan** | invite sent (**Sent** ticked), no reply yet | ✓ | – (they haven't given an email yet) |
   | **2. See you Saturday** | from Wed **17 Feb** | **Coming = Yes** | ✓ | ✓ 17 Feb, ~9 AM (late replies until Fri 19 Feb) |
   | **3. Thank you + photos** | from Sun **21 Feb** | **Coming = Yes** | ✓ | ✓ 21 Feb, ~9 AM |

   **Sending on WhatsApp:**
   - The **WhatsApp** column always shows what's due for each family: **Invite ↗**, **Reply reminder ↗**, **Event reminder ↗** or **Thank-you ↗**. It switches by itself on those dates.
   - Tap the link: WhatsApp opens with the message already typed, sent from your own number. Press Send, then tick that family's **WA reply reminder** / **WA event reminder** / **WA thank-you** box. The link disappears, so whatever is still showing is what's left to send.
   - Families whose invite isn't sent yet keep showing **Invite ↗** until **Sent** is ticked (until 20 Feb).
   - To send a reminder early, or to see the messages: **Reception → WhatsApp column shows… → 1 / 2 / 3**. Choose **By date (normal)** afterwards.
   - The links include the family's number and open their RSVP form directly. Reminders 1 and 2 jump straight to the form; reminder 2 asks them to mark "Not coming" if their plans have changed. The thank-you opens the photo upload.
   - The messages have no emojis, because WhatsApp links break them.
   - Why tap-to-send and not fully automatic: automatic WhatsApp sending needs Meta's paid WhatsApp Business API with a separate business number and pre-approved messages, and the messages wouldn't come from your number. Unofficial "auto-send" tools can get your number banned.

   **Emails:**
   - Sent from mayuranthanushan@gmail.com (shown as "Mr. & Mrs. Mayuran"). The dates they went are written in **Reminder email** and **Thank-you email**, so nobody gets one twice.
   - **Greeting:** one guest is greeted by name ("Dear Thanushan", from the **Family** cell). Several guests are greeted as a family ("Dear Thanushan & Family", "Dear Kumar Family").
   - **Reminder 2** has the date, time, venue, their headcount and food choices, their table (or "scan the QR code at the entrance"), **Get directions** and **Update my reply** buttons, how to mark "Not coming", your phone numbers, and the no-boxed-gifts note.
   - **Reminder 3** thanks them and has an **Upload photos** button. Because it goes to everyone who said they were coming, the wording also suits anyone who couldn't make it in the end.
   - **Limits:** Gmail allows about 100 emails a day; any extra go the next morning.
   - **Check at any time:** **Reception → Check reminders** shows how many families each reminder still has to reach. It sends nothing.

5. **Guest photos** are private:
   - Only you can open the Drive folder. Guests never see each other's photos, and the site never links to the folder. To share an album, make a separate folder of the photos you choose and share that one.
   - Uploads are accepted only from **20 February to 31 March 2027**, only from phone numbers on the guest list (filled in for them from their RSVP or invite link), up to 150 photos per family, and only real image files.
   - Each family's photos go into their own subfolder, and every photo is listed in the **Photos** tab (time, family, number, name, link). If someone uploads something by mistake, delete it from their subfolder.
   - Photos are resized on the guest's phone before sending, which also removes the location data stored in them.
   - **Reception → Make the photos folder private** turns off any "anyone with the link" sharing on the folder and every photo in it. People you added by name in Drive's **Share** box keep access, so check that list too.

---

### If something goes wrong

| Problem                       | Fix                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| RSVP says "didn't go through" | Check `VITE_APPS_SCRIPT_URL` in Vercel, check that the deployment has **Who has access: Anyone**, then redeploy the site.      |
| Reply isn't saved in the Sheet | Run **setup** again, then redeploy the web app as a **New version** (step 3 note).                                             |
| "We couldn't find this number" for an invited family | Find their attempt in **Unmatched**, then add that number to the family's **Phone** cell, after a comma. |
| A family needs more seats     | Change their **Seats**. They can then reply again with the higher number (even after 30 January).                            |
| Photos don't arrive           | Check the dates (`PHOTOS_FROM` / `PHOTOS_UNTIL`), that the guest used a number from the guest list (failed tries are in **Unmatched**), and that the bottom of **Summary** has the photos-folder link. Photos only, no videos; 150 per family (`PHOTO_LIMIT`). |
| Reminder emails didn't send   | In Apps Script, open **Triggers** (⏰ icon) and check there's a daily `sendReminders` trigger. Running **setup** recreates it. Run **checkReminders** and read the Execution log. |
| The same family replied twice | All numbers in a family's **Phone** cell lead to the same row, so a second reply updates it.                                   |
| Upgrading from the old **RSVPs** tab | It's no longer used. Copy those families into **Guests** (with Seats), then delete the old tab.                       |

### Known limitations

- **Someone answering for another family:** anyone who knows a family's phone number can open that family's form and change the reply, but without the code from the family's own link they don't see the family name or email. A forwarded invite link includes the code. Seats can never go above what you set, and nothing can change after the final-count date except reducing or cancelling. Watch the evening email for unexpected changes.
- **Table finder:** anyone at the venue who knows a family's surname (5+ letters, or the exact short name) or phone number can see that family's table. Other families at the table are never shown.
