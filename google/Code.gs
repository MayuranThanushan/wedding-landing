/**
 * Rohit Reddy & Gayathiri — wedding reception backend (Google Apps Script).
 *
 * One Google Sheet is the whole "admin": RSVPs arrive as rows, you add table numbers
 * in the Table column, reminder emails go out automatically, and guest photos are
 * saved into a Google Drive folder.
 *
 * Setup (once): see SETUP.md in the website project. In short:
 *   1. Create a Google Sheet → Extensions → Apps Script → paste this file → Save.
 *   2. Run `setup` once (approve the permissions).
 *   3. Deploy → New deployment → Web app → Execute as: Me · Who has access: Anyone → Deploy.
 *   4. Put the web app URL in Vercel as VITE_APPS_SCRIPT_URL and redeploy the site.
 */

// ------------------------------------------------------------------ settings
var EVENT = {
  title: "Wedding Reception of Gayathiri & Rohit Reddy",
  dateIso: "2027-02-20T18:15:00+05:30", // 6.15 PM onwards, Sri Lanka time
  timeText: "6.15 PM onwards",
  place: "The Liberty Ballroom, 2nd Floor, Ramada by Wyndham",
  address: "30 Sir Mohamed Macan Markar Mawatha, Colombo 03",
  mapsUrl:
    "https://www.google.com/maps/dir/?api=1&destination=Ramada%20by%20Wyndham%20Colombo",
  siteUrl: "https://rohit-gayathiri.vercel.app",
  hosts: "Mr. Alagaratnam Mayuran & Mrs. Jayanthi Mayuran",
};
var REMIND_DAYS_BEFORE = [7, 1]; // emails go out 7 days and 1 day before
var SHEET = "RSVPs";
var HEADERS = [
  "Timestamp",
  "Name",
  "Phone",
  "Email",
  "Coming",
  "People",
  "Veg",
  "Non-veg",
  "Language",
  "Table",
  "Note",
  "Reminder 7d",
  "Reminder 1d",
  "Updated",
];
var COL = {};
HEADERS.forEach(function (h, i) {
  COL[h] = i + 1;
});

// ------------------------------------------------------------------ one-time setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 0);
  sh.getRange(1, 1, 1, HEADERS.length)
    .setValues([HEADERS])
    .setFontWeight("bold")
    .setBackground("#fcecf1");
  sh.setFrozenRows(1);
  sh.getRange("C:C").setNumberFormat("@"); // keep phone numbers as text
  sh.setColumnWidths(1, HEADERS.length, 120);
  sh.setColumnWidth(COL.Name, 200);

  var sum = ss.getSheetByName("Summary") || ss.insertSheet("Summary", 1);
  sum.clear();
  sum.getRange("A1:B9").setValues([
    ["Reception summary", ""],
    ["Families replied", "=COUNTA(RSVPs!B2:B)"],
    ["Families coming", '=COUNTIF(RSVPs!E2:E,"Yes")'],
    ["Families not coming", '=COUNTIF(RSVPs!E2:E,"No")'],
    ["Total guests coming", '=SUMIF(RSVPs!E2:E,"Yes",RSVPs!F2:F)'],
    ["Vegetarian meals", '=SUMIF(RSVPs!E2:E,"Yes",RSVPs!G2:G)'],
    ["Non-vegetarian meals", '=SUMIF(RSVPs!E2:E,"Yes",RSVPs!H2:H)'],
    [
      "Guests without a table",
      '=SUMIFS(RSVPs!F2:F,RSVPs!E2:E,"Yes",RSVPs!J2:J,"")',
    ],
    ["Photos folder", ""],
  ]);
  sum.getRange("A1").setFontWeight("bold").setFontSize(14);
  sum.setColumnWidth(1, 220);

  // Drive folder for guest photos (anyone with the link can view)
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty("FOLDER_ID");
  var folder;
  try {
    folder = folderId && DriveApp.getFolderById(folderId);
  } catch (e) {
    folder = null;
  }
  if (!folder) {
    folder = DriveApp.createFolder("Rohit & Gayathiri – Reception photos");
    props.setProperty("FOLDER_ID", folder.getId());
  }
  folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  sum.getRange("B9").setValue(folder.getUrl());

  // Daily reminder check at ~9 AM (script time zone: set it to Asia/Colombo in Project Settings)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "sendReminders") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("sendReminders")
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .create();

  // Who gets an email on every new RSVP (the sheet owner by default)
  if (!props.getProperty("NOTIFY_EMAIL"))
    props.setProperty("NOTIFY_EMAIL", Session.getEffectiveUser().getEmail());
  Logger.log("Setup done. Photos folder: " + folder.getUrl());
}

// ------------------------------------------------------------------ web app entry points
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === "table") return json_(findTable_(p.q));
  return json_({ ok: true, photos: folderUrl_() });
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "bad_request" });
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (body.action === "rsvp") return json_(saveRsvp_(body));
    if (body.action === "upload") return json_(savePhoto_(body));
    if (body.action === "table") return json_(findTable_(body.q));
    return json_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ RSVP
function saveRsvp_(b) {
  var name = clean_(b.name, 80);
  var phone = clean_(b.phone, 30);
  if (!name || digits_(phone).length < 8) return { ok: false, error: "name" };
  var coming = b.coming === true || b.coming === "yes";
  var people = coming ? clamp_(b.people, 1, 30) : 0;
  var veg = coming ? clamp_(b.veg, 0, people) : 0;
  var nonveg = coming ? people - veg : 0;

  var sh = sheet_();
  var row = rowByPhone_(sh, phone);
  var now = new Date();
  var values = [
    now,
    name,
    phone,
    clean_(b.email, 120),
    coming ? "Yes" : "No",
    people,
    veg,
    nonveg,
    clean_(b.lang, 5),
    "",
    clean_(b.note, 300),
    "",
    "",
    now,
  ];
  if (row) {
    // Keep the original timestamp, table and reminder flags; overwrite the answers.
    var old = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    values[0] = old[0];
    values[COL.Table - 1] = old[COL.Table - 1];
    values[COL["Reminder 7d"] - 1] = old[COL["Reminder 7d"] - 1];
    values[COL["Reminder 1d"] - 1] = old[COL["Reminder 1d"] - 1];
    sh.getRange(row, 1, 1, HEADERS.length).setValues([values]);
  } else {
    sh.appendRow(values);
  }
  notifyOwner_(name, coming, people, veg, nonveg, phone, !!row);
  return { ok: true, updated: !!row };
}

function notifyOwner_(name, coming, people, veg, nonveg, phone, updated) {
  var to = PropertiesService.getScriptProperties().getProperty("NOTIFY_EMAIL");
  if (!to) return;
  var subj =
    (updated ? "Updated RSVP: " : "New RSVP: ") +
    name +
    (coming ? " – coming (" + people + ")" : " – not coming");
  var text =
    name +
    " (" +
    phone +
    ")\n" +
    (coming
      ? "Coming: " +
        people +
        " people · " +
        veg +
        " veg · " +
        nonveg +
        " non-veg"
      : "Not coming") +
    "\n\nOpen the sheet: " +
    SpreadsheetApp.getActiveSpreadsheet().getUrl();
  try {
    MailApp.sendEmail(to, subj, text);
  } catch (e) {
    /* quota or no permission: ignore */
  }
}

// ------------------------------------------------------------------ photos → Drive
function savePhoto_(b) {
  var data = String(b.data || "");
  var m = data.match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/);
  if (!m) return { ok: false, error: "bad_image" };
  var bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > 8 * 1024 * 1024) return { ok: false, error: "too_big" };
  var who = clean_(b.name, 60).replace(/[^\w\s.-]/g, "") || "Guest";
  var stamp = Utilities.formatDate(
    new Date(),
    "Asia/Colombo",
    "yyyy-MM-dd HH.mm.ss",
  );
  var blob = Utilities.newBlob(
    bytes,
    m[1],
    stamp + " – " + who + "." + (m[2] === "jpeg" ? "jpg" : m[2]),
  );
  folder_().createFile(blob);
  return { ok: true };
}

function folder_() {
  var id = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
  if (!id) throw new Error("Run setup first");
  return DriveApp.getFolderById(id);
}
function folderUrl_() {
  try {
    return folder_().getUrl();
  } catch (e) {
    return "";
  }
}

// ------------------------------------------------------------------ table finder (QR at the venue)
/** Matches coming families by name or phone; returns their table and everyone else at it. */
function findTable_(q) {
  q = String(q || "")
    .trim()
    .toLowerCase();
  var qd = digits_(q);
  if (q.replace(/[^\p{L}\p{N}]/gu, "").length < 3)
    return { ok: true, results: [] };
  var rows = sheet_()
    .getDataRange()
    .getValues()
    .slice(1)
    .filter(function (r) {
      return r[COL.Coming - 1] === "Yes";
    });
  var hits = rows
    .filter(function (r) {
      var name = String(r[COL.Name - 1]).toLowerCase();
      var ph = digits_(r[COL.Phone - 1]);
      return (
        name.indexOf(q) >= 0 ||
        (qd.length >= 6 && ph.slice(-9).indexOf(qd.slice(-9)) >= 0)
      );
    })
    .slice(0, 6);
  var results = hits.map(function (r) {
    var table = String(r[COL.Table - 1] || "").trim();
    var mates = !table
      ? []
      : rows
          .filter(function (o) {
            return String(o[COL.Table - 1]).trim() === table && o !== r;
          })
          .map(function (o) {
            return { name: o[COL.Name - 1], people: o[COL.People - 1] };
          });
    return {
      name: r[COL.Name - 1],
      people: r[COL.People - 1],
      table: table,
      mates: mates,
    };
  });
  return { ok: true, results: results };
}

// ------------------------------------------------------------------ reminders (daily trigger)
function sendReminders() {
  var event = new Date(EVENT.dateIso);
  var today = new Date();
  var days = Math.round((startOfDay_(event) - startOfDay_(today)) / 86400000);
  var idx = REMIND_DAYS_BEFORE.indexOf(days);
  if (idx < 0) return;
  var flagCol = idx === 0 ? COL["Reminder 7d"] : COL["Reminder 1d"];
  var sh = sheet_();
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    var email = String(r[COL.Email - 1] || "").trim();
    if (r[COL.Coming - 1] !== "Yes" || !email || r[flagCol - 1]) continue;
    try {
      MailApp.sendEmail({
        to: email,
        subject: reminderSubject_(days),
        htmlBody: reminderHtml_(r, days),
      });
      sh.getRange(i + 1, flagCol).setValue(new Date());
    } catch (e) {
      /* daily quota reached: the rest go tomorrow if still applicable */
    }
  }
}

/** Run by hand to send yourself a sample reminder. */
function testReminder() {
  var to = Session.getEffectiveUser().getEmail();
  var fake = [];
  fake[COL.Name - 1] = "Test Family";
  fake[COL.People - 1] = 3;
  fake[COL.Table - 1] = "5";
  MailApp.sendEmail({
    to: to,
    subject: reminderSubject_(1),
    htmlBody: reminderHtml_(fake, 1),
  });
}

function reminderSubject_(days) {
  return (days === 1 ? "Tomorrow: " : "One week to go: ") + EVENT.title;
}
function reminderHtml_(r, days) {
  var table = r[COL.Table - 1]
    ? '<p style="font-size:18px">Your table: <b>' +
      r[COL.Table - 1] +
      "</b></p>"
    : "";
  return (
    '<div style="font-family:Georgia,serif;color:#4a2233;max-width:520px;margin:auto;padding:24px;background:#fffbf6;border:1px solid #e9d2a0;border-radius:16px;text-align:center">' +
    '<p style="letter-spacing:3px;color:#a87a1f;font-size:12px">' +
    (days === 1 ? "SEE YOU TOMORROW" : "ONE WEEK TO GO") +
    "</p>" +
    '<h1 style="font-weight:normal;color:#5a1d3a;margin:6px 0">Gayathiri &amp; Rohit Reddy</h1>' +
    "<p>Dear " +
    r[COL.Name - 1] +
    ",</p>" +
    "<p>We look forward to welcoming you" +
    (r[COL.People - 1] > 1
      ? " and your family (" + r[COL.People - 1] + ")"
      : "") +
    " at our wedding reception.</p>" +
    '<p style="font-size:18px"><b>Saturday, 20 February 2027 · ' +
    EVENT.timeText +
    "</b><br>" +
    EVENT.place +
    "<br>" +
    EVENT.address +
    "</p>" +
    table +
    '<p><a href="' +
    EVENT.mapsUrl +
    '" style="color:#c2477c">Directions</a> · <a href="' +
    EVENT.siteUrl +
    '" style="color:#c2477c">Invitation</a></p>' +
    '<p style="color:#8b6878">With love,<br>' +
    EVENT.hosts +
    "</p></div>"
  );
}

// ------------------------------------------------------------------ helpers
function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET);
  if (!sh) throw new Error("Run setup first");
  return sh;
}
function rowByPhone_(sh, phone) {
  var d = digits_(phone).slice(-9);
  if (!d) return 0;
  var col = sh
    .getRange(2, COL.Phone, Math.max(sh.getLastRow() - 1, 1), 1)
    .getValues();
  for (var i = 0; i < col.length; i++)
    if (digits_(col[i][0]).slice(-9) === d) return i + 2;
  return 0;
}
function digits_(s) {
  return String(s || "").replace(/\D/g, "");
}
function clean_(s, max) {
  var v = String(s == null ? "" : s)
    .replace(/[\u0000-\u001f]/g, " ")
    .trim()
    .slice(0, max);
  return /^[=+\-@]/.test(v) ? "'" + v : v; // never let guest text become a spreadsheet formula
}
function clamp_(n, lo, hi) {
  n = parseInt(n, 10);
  if (isNaN(n)) n = lo;
  return Math.max(lo, Math.min(hi, n));
}
function startOfDay_(d) {
  var x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
