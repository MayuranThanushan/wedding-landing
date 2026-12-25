/**
 * Rohit Reddy & Gayathiri — reception backend (Google Apps Script).
 *
 * One Google Sheet is the whole "admin":
 *   Guests    – YOU list every invited family (name, phone number(s), seats). The website finds the
 *               family by phone number, caps the reply at their seats and writes the answer on their row.
 *               Each row has a "Send invite" WhatsApp link and a colour-coded Status.
 *   Tables    – your tables and seats; Used / Free update live. Assigning a family to a table that
 *               has no room is undone with a message.
 *   Unmatched – replies whose phone number isn't on the guest list, or whose name doesn't match that
 *               number's family (with what they tried to send, so nothing is lost; call them back).
 *   RSVPs     – (sites that were live before the guest list) the old replies tab. It is only ever READ:
 *               `importOldRsvps` copies those families into Guests.
 *   Summary   – totals for you and the caterer.
 * Reminder emails go to guests automatically, you get one summary email each evening, and guest
 * photos are saved into a Google Drive folder.
 *
 * Setup (once): see SETUP.md in the website project. In short:
 *   1. Create a Google Sheet → Extensions → Apps Script → paste this file → Save.
 *   2. Project Settings → Time zone: (GMT+05:30) Colombo. Run `setup` once (approve the permissions).
 *   3. Deploy → New deployment → Web app → Execute as: Me · Who has access: Anyone → Deploy.
 *   4. Put the web app URL in Vercel as VITE_APPS_SCRIPT_URL and redeploy the site.
 */

// ------------------------------------------------------------------ settings
var EVENT = {
  title: "Reception of Rohit Reddy & Gayathiri",
  dateIso: "2027-02-20T18:15:00+05:30", // 6.15 PM onwards, Sri Lanka time
  dateText: "Saturday, 20th February 2027",
  timeText: "6.15 PM onwards",
  place: "The Liberty Ballroom, 2nd Floor, Ramada by Wyndham",
  address: "30 Sir Mohamed Macan Markar Mawatha, Colombo 03",
  mapsUrl:
    "https://www.google.com/maps/dir/?api=1&destination=Ramada%20by%20Wyndham%20Colombo",
  siteUrl: "https://rohit-gayathiri.vercel.app",
  hosts: "Mr. Alagaratnam Mayuran & Mrs. Jayanthi Mayuran",
  contacts: [
    ["Mr. Alagaratnam Mayuran", "+94 77 758 3206"],
    ["Mrs. Jayanthi Mayuran", "+94 77 365 2081"],
  ],
  replyBy: "20th January 2027",
};
var LOCK_INCREASES_FROM = "2027-01-30"; // from this Sri Lanka date, families who already replied can't add people (they can still reduce or cancel)
var DEFAULT_SEATS = 2; // used when a family's Seats cell is left empty
var REMIND_FROM_DAYS = 2; // ONE reminder email: 2 days before (Thu 18 Feb, ~9 AM) …
var REMIND_UNTIL_DAYS = 1; // … and families who reply later get it 1 day before (Fri 19 Feb). Nothing after that.
var SENDER_EMAIL = "mayuranthanushan@gmail.com"; // the Google account this script must run as; emails go out from it
var SENDER_NAME = "Mr. & Mrs. Mayuran";
var DIGEST_HOUR = 20; // your daily summary email, ~8 PM
var NO_GIFTS =
  "Your blessings are the greatest gift to us; we kindly request no boxed gifts.";

var SHEET = "Guests";
var HEADERS = [
  "Family", // you
  "Phone", // you: one or more numbers, separated by commas (e.g. "077 123 4567, 071 765 4321")
  "Seats", // you: how many people this family is invited as
  "Sent", // you: tick after sending the invite
  "Send invite", // automatic: WhatsApp link with a personal message
  "Status", // automatic
  "Table", // you: pick from the dropdown
  "Notes", // you
  "Coming", // website (or you, for replies by phone call)
  "People",
  "Veg",
  "Non-veg",
  "Email",
  "Language",
  "Replied from",
  "First reply",
  "Updated",
  "Reminder sent", // date the reminder email went
  "Replied as", // the name the guest typed (used to greet one-person replies)
];
var COL = {};
HEADERS.forEach(function (h, i) {
  COL[h] = i + 1;
});
var REPLY_COLS = COL.Updated - COL.Coming + 1; // Coming … Updated, written together by the website
var STATUS = {
  coming: "Coming",
  notComing: "Not coming",
  waiting: "Sent – no reply",
  notSent: "Not sent",
};
var TABLE_ROWS = 60; // rows prepared in the Tables tab

// ------------------------------------------------------------------ one-time setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // Safety first: never overwrite a tab we didn't make. (The old RSVPs tab is never touched at all.)
  [[SHEET, HEADERS[0]], ["Tables", "Table"], ["Unmatched", "Phone"]].forEach(function (x) {
    var t = ss.getSheetByName(x[0]);
    var a1 = t ? String(t.getRange(1, 1).getValue()).trim() : "";
    if (a1 && a1 !== x[1])
      throw new Error("A '" + x[0] + "' tab already exists with other content. Rename that tab, then run setup again. Nothing was changed.");
  });
  var oldSum = ss.getSheetByName("Summary");
  if (oldSum && /RSVPs!/.test(oldSum.getRange(2, 2).getFormula())) oldSum.setName("Old summary"); // keep the live totals as they were

  // Guests
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 0);
  sh.getRange(1, 1, 1, HEADERS.length)
    .setValues([HEADERS])
    .setFontWeight("bold")
    .setBackground("#fcecf1");
  sh.getRange(1, COL.Status).setFormula(
    '={"Status";ARRAYFORMULA(IF(A2:A="","",IF(I2:I="Yes","' +
      STATUS.coming +
      '",IF(I2:I="No","' +
      STATUS.notComing +
      '",IF(D2:D=TRUE,"' +
      STATUS.waiting +
      '","' +
      STATUS.notSent +
      '")))))}',
  );
  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  var rows = Math.max(sh.getMaxRows() - 1, 1);
  sh.getRange(2, COL.Phone, rows, 1).setNumberFormat("@"); // keep the leading 0 of phone numbers
  sh.getRange(2, COL.Sent, Math.min(rows, 999), 1).insertCheckboxes();
  sh.getRange(2, COL.Coming, rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(["Yes", "No"], true)
      .build(),
  );
  sh.setColumnWidths(1, HEADERS.length, 110);
  sh.setColumnWidth(COL.Family, 200);
  sh.setColumnWidth(COL.Phone, 190);
  sh.setColumnWidth(COL.Status, 130);
  sh.setColumnWidth(COL.Notes, 180);
  var st = sh.getRange(2, COL.Status, rows, 1);
  var color = function (text, bg, fg) {
    return SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo(text)
      .setBackground(bg)
      .setFontColor(fg)
      .setRanges([st])
      .build();
  };
  sh.setConditionalFormatRules([
    color(STATUS.coming, "#d9f2df", "#1d6b34"),
    color(STATUS.notComing, "#eeeeee", "#666666"),
    color(STATUS.waiting, "#fff1cc", "#8a5a00"),
    color(STATUS.notSent, "#fde0e0", "#9b1030"),
  ]);
  sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
    if (p.getDescription() === "automatic") p.remove();
  });
  sh.getRange(1, COL["Send invite"], sh.getMaxRows(), 2)
    .protect()
    .setDescription("automatic")
    .setWarningOnly(true);

  // Tables
  var tb = ss.getSheetByName("Tables");
  if (!tb) {
    tb = ss.insertSheet("Tables", 1);
    tb.getRange(1, 1, 1, 4)
      .setValues([["Table", "Seats", "Used", "Free"]])
      .setFontWeight("bold")
      .setBackground("#fcecf1");
    var seed = [];
    for (var t = 1; t <= 20; t++) seed.push([t, 10]);
    tb.getRange(2, 1, seed.length, 2).setValues(seed); // edit to your real tables
    tb.setFrozenRows(1);
  }
  // Table dropdown in Guests (needs the Tables tab to exist first)
  sh.getRange(2, COL.Table, rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInRange(tb.getRange("A2:A"), true)
      .setAllowInvalid(true) // a very big family can be written as "3 + 4" by hand
      .build(),
  );
  var f = [];
  for (var r = 2; r <= TABLE_ROWS + 1; r++) {
    // Used = confirmed people of families coming + reserved seats of families who haven't replied yet
    var g = "Guests!$G:$G,A" + r;
    f.push([
      '=IF(A' + r + '="","",SUMIFS(Guests!$J:$J,' + g + ',Guests!$I:$I,"Yes")+SUMIFS(Guests!$C:$C,' + g +
        ')-SUMIFS(Guests!$C:$C,' + g + ',Guests!$I:$I,"Yes")-SUMIFS(Guests!$C:$C,' + g + ',Guests!$I:$I,"No"))',
      '=IF(A' + r + '="","",B' + r + "-C" + r + ")",
    ]);
  }
  tb.getRange(2, 3, TABLE_ROWS, 2).setFormulas(f);
  tb.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setBackground("#fde0e0")
      .setFontColor("#9b1030")
      .setRanges([tb.getRange(2, 4, TABLE_ROWS, 1)])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberEqualTo(0)
      .setBackground("#eeeeee")
      .setRanges([tb.getRange(2, 4, TABLE_ROWS, 1)])
      .build(),
  ]);

  // Unmatched
  var um = ss.getSheetByName("Unmatched") || ss.insertSheet("Unmatched", 2);
  um.getRange(1, 1, 1, 8)
    .setValues([["Phone", "Name typed", "Why", "Reply they tried to send", "Tries", "First try", "Last try", "Language"]])
    .setFontWeight("bold")
    .setBackground("#fcecf1");
  um.getRange("A:A").setNumberFormat("@");
  um.setFrozenRows(1);

  // Summary
  var sum = ss.getSheetByName("Summary") || ss.insertSheet("Summary", 3);
  sum.clear();
  var F = "Guests!F2:F";
  var lines = [
    ["Reception summary", ""],
    ["Families on the guest list", "=COUNTA(Guests!A2:A)"],
    ["Seats offered", "=SUM(Guests!C2:C)"],
    ["Invites not sent yet", '=COUNTIF(' + F + ',"' + STATUS.notSent + '")'],
    ["Sent, waiting for a reply", '=COUNTIF(' + F + ',"' + STATUS.waiting + '")'],
    ["Families coming", '=COUNTIF(' + F + ',"' + STATUS.coming + '")'],
    ["Families not coming", '=COUNTIF(' + F + ',"' + STATUS.notComing + '")'],
    ["Guests coming (confirmed)", '=SUMIF(Guests!I2:I,"Yes",Guests!J2:J)'],
    ["Vegetarian meals", '=SUMIF(Guests!I2:I,"Yes",Guests!K2:K)'],
    ["Non-vegetarian meals", '=SUMIF(Guests!I2:I,"Yes",Guests!L2:L)'],
    ["Seats held for families yet to reply", '=SUMIFS(Guests!C2:C,Guests!A2:A,"<>",Guests!I2:I,"")'],
    ["Guests coming without a table", '=SUMIFS(Guests!J2:J,Guests!I2:I,"Yes",Guests!G2:G,"")'],
    ["Table seats in total", "=SUM(Tables!B2:B)"],
    ["Tables over capacity", '=COUNTIF(Tables!D2:D,"<0")'],
    ["Replies not matched to the guest list", "=COUNTA(Unmatched!A2:A)"],
    ["Photos folder", ""],
  ];
  sum.getRange(1, 1, lines.length, 2).setValues(lines);
  sum.getRange("A1").setFontWeight("bold").setFontSize(14);
  sum.setColumnWidth(1, 280);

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
  sum.getRange(lines.length, 2).setValue(folder.getUrl());

  // Daily triggers: guest reminders ~9 AM, your summary email ~8 PM
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var h = t.getHandlerFunction();
    if (h === "sendReminders" || h === "sendDigest") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("sendReminders").timeBased().everyDays(1).atHour(9).create();
  ScriptApp.newTrigger("sendDigest").timeBased().everyDays(1).atHour(DIGEST_HOUR).create();

  // Who gets the daily summary (the sheet owner by default)
  if (!props.getProperty("NOTIFY_EMAIL"))
    props.setProperty("NOTIFY_EMAIL", Session.getEffectiveUser().getEmail());
  if (!props.getProperty("LAST_DIGEST"))
    props.setProperty("LAST_DIGEST", String(Date.now()));

  refreshInviteLinks();
  if (ss.getSheetByName("RSVPs"))
    Logger.log("Note: the old 'RSVPs' tab is no longer used. Copy any families from it into Guests, then delete it.");
  Logger.log("Setup done. Photos folder: " + folder.getUrl());
}

/** Adds a "Reception" menu to the Sheet. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Reception")
    .addItem("Refresh WhatsApp invite links", "refreshInviteLinks")
    .addItem("Email me today's summary now", "sendDigestNow")
    .addItem("Check reminders (sends nothing)", "checkReminders")
    .addItem("Copy replies from the old RSVPs tab", "importOldRsvps")
    .addToUi();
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
  if (!lock.tryLock(20000)) return json_({ ok: false, error: "busy" });
  try {
    if (body.action === "lookup") return json_(lookup_(body));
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

// ------------------------------------------------------------------ guest list
/** All numbers in a Phone cell ("077 123 4567, +91 98765 43210") as their last 9 digits. */
function phoneKeys_(cell) {
  return String(cell || "")
    .split(/[,;\/|]|\bor\b/i)
    .map(function (p) {
      return digits_(p).slice(-9);
    })
    .filter(function (k) {
      return k.length >= 8;
    });
}

/** { row (sheet row number), r (values) } of the family that owns this phone number, or null. */
function findGuest_(sh, phone) {
  var key = digits_(phone).slice(-9);
  if (key.length < 8) return null;
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (!String(data[i][COL.Family - 1]).trim()) continue;
    if (phoneKeys_(data[i][COL.Phone - 1]).indexOf(key) >= 0)
      return { row: i + 1, r: data[i] };
  }
  return null;
}

function seatsOf_(r) {
  var n = parseInt(r[COL.Seats - 1], 10);
  return isNaN(n) || n < 1 ? DEFAULT_SEATS : Math.min(n, 30);
}
function isLocked_() {
  return (
    Utilities.formatDate(new Date(), "Asia/Colombo", "yyyy-MM-dd") >=
    LOCK_INCREASES_FROM
  );
}
/** The most people this family may reply with right now. */
function maxPeople_(r, locked) {
  var seats = seatsOf_(r);
  if (!locked) return seats;
  var coming = r[COL.Coming - 1];
  if (coming === "Yes")
    return Math.min(seats, parseInt(r[COL.People - 1], 10) || seats);
  if (coming === "No") return 0; // after the lock date, changing "No" to "Yes" needs a call
  return seats; // never replied: their seats were held for them, so they can still reply in full
}
/** Seats a family takes at their table: confirmed people, or their full allowance until they reply. */
function seatsNeeded_(r) {
  var coming = r[COL.Coming - 1];
  if (coming === "Yes") return parseInt(r[COL.People - 1], 10) || 0;
  if (coming === "No") return 0;
  return seatsOf_(r);
}

/**
 * Phone number AND name must both fit: the number finds the family's row, and at least one word of the
 * name the guest types must match a word of the Family cell ("Ravi Kumar" fits "Kumar Family"; a small
 * typo is forgiven). Put first names in the cell too if you like: "Kumar Family (Ravi, Priya)".
 * Titles and "family" are ignored; a Family cell with no usable word accepts any name.
 */
var NAME_SKIP = ["family", "mr", "mrs", "ms", "miss", "dr", "prof", "sri", "shri", "smt", "thiru", "tmt", "and", "the", "with"];
function nameWords_(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{M}]+/u)
    .filter(function (w) {
      return w.length >= 3 && NAME_SKIP.indexOf(w) < 0;
    });
}
function nameMatches_(typed, family) {
  var fam = nameWords_(family);
  if (!fam.length) return true;
  return nameWords_(typed).some(function (t) {
    return fam.some(function (f) {
      if (t === f) return true;
      if (Math.min(t.length, f.length) >= 4 && (t.indexOf(f) === 0 || f.indexOf(t) === 0)) return true;
      return t.length >= 5 && f.length >= 5 && oneEditApart_(t, f);
    });
  });
}
function oneEditApart_(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  var i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}

/** The family for this phone + name, or null (and the attempt is written to Unmatched). */
function matchGuest_(sh, phone, name, lang, tried) {
  var g = findGuest_(sh, phone);
  if (g && nameMatches_(name, g.r[COL.Family - 1])) return g;
  logUnmatched_(phone, name, g ? "Name doesn't match " + g.r[COL.Family - 1] : "Number not on the guest list", tried || "", lang);
  return null;
}

/** Step 1 of the RSVP: find the family by phone number + name. */
function lookup_(b) {
  var phone = normPhone_(b.phone);
  var name = clean_(b.name, 80);
  if (!phone) return { ok: false, error: "phone" };
  if (!nameWords_(name).length) return { ok: false, error: "name" };
  var g = matchGuest_(sheet_(), phone, name, clean_(b.lang, 5), "(only looked up)");
  if (!g) return { ok: true, found: false }; // same answer either way: never reveal whose number it is
  var r = g.r;
  var locked = isLocked_();
  var coming = r[COL.Coming - 1];
  return {
    ok: true,
    found: true,
    family: String(r[COL.Family - 1]),
    seats: seatsOf_(r),
    max: maxPeople_(r, locked),
    locked: locked,
    reply:
      coming === "Yes" || coming === "No"
        ? {
            coming: coming === "Yes",
            people: parseInt(r[COL.People - 1], 10) || 0,
            veg: parseInt(r[COL.Veg - 1], 10) || 0,
            email: String(r[COL.Email - 1] || ""),
          }
        : null,
  };
}

/**
 * Step 2: save the answer onto the family's row (only families on the list, within their seats).
 * Also accepts replies from the old one-step form (it sends the same fields), so a page cached on a
 * guest's phone during the switch-over still works, or lands in Unmatched with the full reply.
 */
function saveRsvp_(b) {
  var phone = normPhone_(b.phone);
  var name = clean_(b.name, 80);
  if (!phone) return { ok: false, error: "phone" };
  var email = validEmail_(b.email) ? clean_(b.email, 120) : ""; // a mistyped email is dropped, never the reply
  var coming = b.coming === true || b.coming === "yes";
  var people = coming ? clamp_(b.people, 1, 30) : 0;
  var veg = coming ? clamp_(b.veg, 0, people) : 0;
  var tried = coming ? "Coming: " + people + " (" + veg + " veg, " + (people - veg) + " non-veg)" : "Not coming";
  if (email) tried += " · " + email;
  var sh = sheet_();
  var g = matchGuest_(sh, phone, name, clean_(b.lang, 5), tried);
  if (!g) return { ok: false, error: "not_found" };
  var max = maxPeople_(g.r, isLocked_());
  if (coming && people > max)
    return { ok: false, error: isLocked_() && max < seatsOf_(g.r) ? "locked" : "too_many", max: max };
  var now = new Date();
  var first = g.r[COL["First reply"] - 1] || now;
  sh.getRange(g.row, COL.Coming, 1, REPLY_COLS).setValues([
    [
      coming ? "Yes" : "No",
      people,
      veg,
      people - veg,
      email,
      clean_(b.lang, 5),
      phone,
      first,
      now,
    ],
  ]);
  sh.getRange(g.row, COL["Replied as"]).setValue(name);
  return { ok: true, family: String(g.r[COL.Family - 1]), emailDropped: !!b.email && !email };
}

/** One row per phone + name; repeats just count up and keep the latest reply they tried. */
function logUnmatched_(phone, name, why, tried, lang) {
  var um = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Unmatched");
  if (!um) return;
  var key = digits_(phone).slice(-9) + "|" + String(name).trim().toLowerCase();
  var data = um.getDataRange().getValues();
  var now = new Date();
  for (var i = 1; i < data.length; i++) {
    if (digits_(data[i][0]).slice(-9) + "|" + String(data[i][1]).trim().toLowerCase() === key) {
      um.getRange(i + 1, 3, 1, 6).setValues([[
        why,
        tried && tried !== "(only looked up)" ? tried : data[i][3] || tried,
        (+data[i][4] || 0) + 1,
        data[i][5],
        now,
        lang,
      ]]);
      return;
    }
  }
  um.appendRow([phone, name, why, tried, 1, now, now, lang]);
}

// ------------------------------------------------------------------ moving a live site onto the guest list
/**
 * Copies every family from the old RSVPs tab into Guests. The RSVPs tab is only READ, never changed.
 * Safe to run again and again: a family already in Guests (matched by phone) is only updated if their
 * RSVPs reply is newer, and your Seats / Table / Notes are never overwritten.
 * New rows get Seats = the number they replied with (check it!), Sent ticked, and a note.
 */
function importOldRsvps() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var old = ss.getSheetByName("RSVPs");
  if (!old) return Logger.log("There is no RSVPs tab, so there is nothing to copy.");
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sh = sheet_();
    var od = old.getDataRange().getValues();
    var h = od[0].map(function (x) {
      return String(x).trim();
    });
    var at = function (row, col) {
      var k = h.indexOf(col);
      return k < 0 ? "" : row[k];
    };
    var added = 0, updated = 0, same = 0;
    for (var i = 1; i < od.length; i++) {
      var o = od[i];
      var phone = String(at(o, "Phone")).trim();
      var name = String(at(o, "Name")).trim();
      if (!name && !phone) continue;
      var coming = at(o, "Coming") === "Yes" || at(o, "Coming") === "No" ? at(o, "Coming") : "";
      var people = +at(o, "People") || 0;
      var veg = +at(o, "Veg") || 0;
      var nonveg = at(o, "Non-veg") === "" ? Math.max(people - veg, 0) : +at(o, "Non-veg") || 0;
      var ts = at(o, "Timestamp");
      var upd = at(o, "Updated") || ts;
      var reply = [coming, people, veg, nonveg, at(o, "Email"), at(o, "Language"), phone, ts, upd];
      var g = digits_(phone).length >= 8 ? findGuest_(sh, phone) : null;
      if (g) {
        var gu = g.r[COL.Updated - 1];
        var newer = !g.r[COL.Coming - 1] || (upd instanceof Date && (!(gu instanceof Date) || upd.getTime() > gu.getTime()));
        if (!newer) { same++; continue; }
        reply[7] = g.r[COL["First reply"] - 1] || ts;
        sh.getRange(g.row, COL.Coming, 1, REPLY_COLS).setValues([reply]);
        if (!String(g.r[COL.Table - 1]).trim() && at(o, "Table") !== "") sh.getRange(g.row, COL.Table).setValue(at(o, "Table"));
        if (!g.r[COL["Replied as"] - 1] && name) sh.getRange(g.row, COL["Replied as"]).setValue(name);
        updated++;
      } else {
        var row = firstEmptyRow_(sh);
        // written in pieces so the automatic Send invite / Status columns are left alone
        sh.getRange(row, COL.Family, 1, 4).setValues([[name || phone, phone, coming === "Yes" ? Math.max(people, 1) : "", true]]);
        sh.getRange(row, COL.Table, 1, 2).setValues([[at(o, "Table"), "Imported from RSVPs – check seats" + (at(o, "Note") ? " · " + at(o, "Note") : "")]]);
        sh.getRange(row, COL.Coming, 1, REPLY_COLS).setValues([reply]);
        sh.getRange(row, COL["Replied as"]).setValue(name); // (the old tab's reminder flags are never set before February)
        added++;
      }
    }
    refreshInviteLinks();
    var msg = "Copied from RSVPs: " + added + " new families, " + updated + " updated, " + same + " already up to date. The RSVPs tab was not changed.";
    Logger.log(msg);
    try { ss.toast(msg, "Import done", 10); } catch (e) { /* run from the editor */ }
  } finally {
    lock.releaseLock();
  }
}
function firstEmptyRow_(sh) {
  var n = Math.max(sh.getMaxRows() - 1, 1);
  var v = sh.getRange(2, COL.Family, n, 1).getValues();
  for (var i = 0; i < v.length; i++) if (!String(v[i][0]).trim()) return i + 2;
  sh.insertRowAfter(sh.getMaxRows());
  return sh.getMaxRows();
}

// ------------------------------------------------------------------ WhatsApp invite links
/** The number in wa.me format: first number in the cell, local 0 → 94 (Sri Lanka). */
function waNumber_(cell) {
  var d = digits_(String(cell || "").split(/[,;\/|]|\bor\b/i)[0]);
  if (d.length === 9) return "94" + d; // the Sheet dropped the leading 0
  if (d.charAt(0) === "0") return "94" + d.slice(1);
  return d;
}
/**
 * The WhatsApp invitation (your wording). The link carries the family's number (?p=…) so the RSVP form
 * opens with it already filled in; set INVITE_LINK_WITH_PHONE to false for the plain site address.
 */
var INVITE_LINK_WITH_PHONE = true;
function inviteMessage_(family, seats, phoneCell) {
  var many = seats > 1;
  var local = digits_(String(phoneCell || "").split(/[,;\/|]|\bor\b/i)[0]);
  var link = INVITE_LINK_WITH_PHONE && local ? EVENT.siteUrl + "/?p=" + local : EVENT.siteUrl;
  return (
    "Dear " + greeting_(family, seats, "") + "\n\n" +
    "With immense joy and pleasure, we, Mr. & Mrs. Mayuran, cordially invite you" + (many ? " and your family" : "") + " to join us in celebrating the reception of our beloved daughter, Gayathiri and Rohit Reddy. ❤️\n\n" +
    "Your gracious presence and blessings would make the celebration even more memorable.\n\n" +
    "Kindly open your invitation and RSVP through the link below:\n\n" +
    "💌 " + link + "\n\n" +
    "With warm regards and love."
  );
}
function inviteLink_(r) {
  var family = String(r[COL.Family - 1] || "").trim();
  if (!family || !digits_(r[COL.Phone - 1])) return null;
  return (
    "https://wa.me/" + waNumber_(r[COL.Phone - 1]) + "?text=" +
    encodeURIComponent(inviteMessage_(family, seatsOf_(r), r[COL.Phone - 1]))
  );
}
function setInviteLink_(sh, row, r) {
  var url = inviteLink_(r);
  var cell = sh.getRange(row, COL["Send invite"]);
  if (!url) return cell.clearContent();
  cell.setRichTextValue(
    SpreadsheetApp.newRichTextValue().setText("WhatsApp ↗").setLinkUrl(url).build(),
  );
}
/** Menu item (also run by setup): rebuild every row's WhatsApp link. */
function refreshInviteLinks() {
  var sh = sheet_();
  var data = sh.getDataRange().getValues();
  if (data.length < 2) return;
  var cells = data.slice(1).map(function (r) {
    var url = inviteLink_(r);
    var b = SpreadsheetApp.newRichTextValue().setText(url ? "WhatsApp ↗" : "");
    return [url ? b.setLinkUrl(url).build() : b.build()];
  });
  sh.getRange(2, COL["Send invite"], cells.length, 1).setRichTextValues(cells);
}

// ------------------------------------------------------------------ edits in the Sheet
/** Runs on every edit you make: keeps invite links fresh and stops a table from being over-filled. */
function onEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (sh.getName() !== SHEET) return;
  var row = e.range.getRow();
  var col = e.range.getColumn();
  var last = row + e.range.getNumRows() - 1;
  var lastCol = col + e.range.getNumColumns() - 1;
  if (last < 2) return;
  if (col <= COL.Seats) {
    var top = Math.max(row, 2);
    var vals = sh.getRange(top, 1, last - top + 1, HEADERS.length).getValues();
    for (var i = 0; i < vals.length; i++) setInviteLink_(sh, top + i, vals[i]);
  }
  if (e.range.getNumRows() === 1 && col <= COL.Table && lastCol >= COL.Table && row >= 2)
    guardTable_(sh, row, e.range.getNumColumns() === 1 ? e.oldValue : undefined);
}

/** If this row's table has no room for the family, undo the assignment and say why. */
function guardTable_(sh, row, oldValue) {
  var data = sh.getDataRange().getValues();
  var me = data[row - 1];
  var name = tableKey_(me[COL.Table - 1]);
  if (!name) return;
  var tables = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Tables");
  if (!tables) return;
  var seats = null;
  var label = "";
  tables.getDataRange().getValues().slice(1).forEach(function (t) {
    if (tableKey_(t[0]) === name) {
      seats = parseInt(t[1], 10) || 0;
      label = String(t[0]);
    }
  });
  if (seats === null) return; // not one of the listed tables (e.g. "3 + 4"): leave it to you
  var used = 0;
  for (var i = 1; i < data.length; i++)
    if (i !== row - 1 && tableKey_(data[i][COL.Table - 1]) === name) used += seatsNeeded_(data[i]);
  var need = seatsNeeded_(me);
  if (used + need <= seats) return;
  sh.getRange(row, COL.Table).setValue(oldValue === undefined ? "" : oldValue);
  var msg =
    "Table " + label + " has " + Math.max(seats - used, 0) + " of " + seats + " seats free, but " +
    me[COL.Family - 1] + " needs " + need + ". The table was not changed.";
  try {
    SpreadsheetApp.getUi().alert("Table is full", msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (err) {
    SpreadsheetApp.getActiveSpreadsheet().toast(msg, "Table is full", 10);
  }
}
function tableKey_(v) {
  return String(v == null ? "" : v).trim().toLowerCase().replace(/^table\s*/, "");
}

// ------------------------------------------------------------------ photos → Drive
function savePhoto_(b) {
  var data = String(b.data || "");
  var m = data.match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/);
  if (!m) return { ok: false, error: "bad_image" };
  var bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > 8 * 1024 * 1024) return { ok: false, error: "too_big" };
  var who = clean_(b.name, 60).replace(/[^\w\s.-]/g, "") || "Guest";
  var stamp = Utilities.formatDate(new Date(), "Asia/Colombo", "yyyy-MM-dd HH.mm.ss");
  var blob = Utilities.newBlob(
    bytes,
    m[1],
    stamp + " – " + who + "." + (m[2] === "jpeg" ? "jpg" : m[2]),
  );
  var folder = folder_();
  folder.createFile(blob);
  return { ok: true, folder: folder.getUrl() };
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
/**
 * Matches coming families by name or phone; returns only their own table (never who else sits there).
 * 5+ letters: any part of the family name. 3–4 letters: only an exact whole word ("Rao"), so short
 * guesses like "kum" don't list families. Phone: 6+ digits.
 */
function findTable_(q) {
  q = String(q || "").trim().toLowerCase();
  var qd = digits_(q);
  var len = q.replace(/[^\p{L}\p{N}]/gu, "").length;
  if (len < 3) return { ok: true, results: [] };
  var rows = sheet_()
    .getDataRange()
    .getValues()
    .slice(1)
    .filter(function (r) {
      return r[COL.Coming - 1] === "Yes";
    });
  var hits = rows
    .filter(function (r) {
      var name = String(r[COL.Family - 1]).toLowerCase();
      return (
        (len >= 5 ? name.indexOf(q) >= 0 : name.split(/[^\p{L}\p{N}]+/u).indexOf(q) >= 0) ||
        (qd.length >= 6 &&
          String(r[COL.Phone - 1] + "," + r[COL["Replied from"] - 1])
            .split(/[,;\/|]|\bor\b/i)
            .some(function (p) {
              p = digits_(p);
              return p.length >= 8 && (p.indexOf(qd.replace(/^0/, "")) >= 0 || p.slice(-9) === qd.slice(-9));
            }))
      );
    })
    .slice(0, 6);
  return {
    ok: true,
    results: hits.map(function (r) {
      return {
        name: r[COL.Family - 1],
        people: r[COL.People - 1],
        table: String(r[COL.Table - 1] || "").trim(),
      };
    }),
  };
}

// ------------------------------------------------------------------ your daily summary email
/**
 * Runs every evening (trigger made by `setup`): one email with the day's new replies and changes,
 * unknown numbers that tried to reply, and over-full tables. Nothing new → no email.
 * (Replaces the old one-email-per-RSVP, which used up Gmail's daily limit needed for guest reminders.)
 */
function sendDigest() {
  sendDigest_(false);
}
function sendDigestNow() {
  sendDigest_(true);
}
function sendDigest_(always) {
  var props = PropertiesService.getScriptProperties();
  var to = props.getProperty("NOTIFY_EMAIL");
  if (!to) return;
  var since = +props.getProperty("LAST_DIGEST") || 0;
  var now = Date.now();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var data = sheet_().getDataRange().getValues().slice(1);

  var changes = [];
  var t = { coming: 0, guests: 0, veg: 0, nonveg: 0, waiting: 0, notSent: 0, no: 0 };
  data.forEach(function (r) {
    if (!String(r[COL.Family - 1]).trim()) return;
    var c = r[COL.Coming - 1];
    if (c === "Yes") {
      t.coming++;
      t.guests += +r[COL.People - 1] || 0;
      t.veg += +r[COL.Veg - 1] || 0;
      t.nonveg += +r[COL["Non-veg"] - 1] || 0;
    } else if (c === "No") t.no++;
    else if (r[COL.Sent - 1] === true) t.waiting++;
    else t.notSent++;
    var upd = r[COL.Updated - 1];
    if (upd instanceof Date && upd.getTime() > since) {
      var first = r[COL["First reply"] - 1];
      var isNew = first instanceof Date && first.getTime() > since;
      changes.push(
        (isNew ? "• New: " : "• Changed: ") + r[COL.Family - 1] + " – " +
          (c === "Yes" ? "coming, " + r[COL.People - 1] + " of " + seatsOf_(r) + " seats" : "not coming"),
      );
    }
  });
  var unknown = [];
  var um = ss.getSheetByName("Unmatched");
  if (um)
    um.getDataRange().getValues().slice(1).forEach(function (u) {
      if (u[6] instanceof Date && u[6].getTime() > since)
        unknown.push("• " + u[0] + " – " + u[1] + ": " + u[2] + (u[3] && u[3] !== "(only looked up)" ? " – tried to send: " + u[3] : "") + " (" + u[4] + " tries)");
    });
  var over = [];
  var tb = ss.getSheetByName("Tables");
  if (tb)
    tb.getDataRange().getValues().slice(1).forEach(function (x) {
      if (x[0] !== "" && typeof x[3] === "number" && x[3] < 0) over.push("• Table " + x[0] + ": " + -x[3] + " too many");
    });

  props.setProperty("LAST_DIGEST", String(now));
  if (!always && !changes.length && !unknown.length) return; // over-full tables are listed whenever a summary goes

  var body =
    (changes.length ? "Replies since the last summary:\n" + changes.join("\n") + "\n\n" : "No new replies.\n\n") +
    (unknown.length ? "Replies NOT matched to the guest list (please call them, then fix their Phone or Family cell in Guests):\n" + unknown.join("\n") + "\n\n" : "") +
    (over.length ? "Tables over capacity (a family added people after being seated):\n" + over.join("\n") + "\n\n" : "") +
    "Totals\n" +
    "Coming: " + t.coming + " families, " + t.guests + " guests (" + t.veg + " veg · " + t.nonveg + " non-veg)\n" +
    "Not coming: " + t.no + " families\n" +
    "Sent, waiting for a reply: " + t.waiting + " families\n" +
    "Invites not sent yet: " + t.notSent + " families\n\n" +
    "Open the sheet: " + ss.getUrl();
  try {
    MailApp.sendEmail(to, "Reception RSVPs – " + changes.length + " new or changed", body);
  } catch (e) {
    Logger.log("Summary email failed: " + e);
  }
}

// ------------------------------------------------------------------ names: one person or a family
/** "Kumar Family (Ravi, Priya)" → "Kumar Family" (the bracket part is only for matching names). */
function displayFamily_(cell) {
  return String(cell || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}
function titleCase_(s) {
  return s === s.toLowerCase() ? s.replace(/(^|[\s.'-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }) : s;
}
/**
 * Who to greet. One person → their own name ("Thanushan"; the name they typed if it fits the family).
 * Several → the family ("Kumar Family", "Mr. & Mrs. Silva", or "Thanushan & Family").
 */
function greeting_(cell, count, typed) {
  var fam = displayFamily_(cell);
  if (count <= 1) {
    var t = String(typed || "").replace(/^'/, "").trim();
    if (t && nameMatches_(t, cell)) return titleCase_(t);
    return fam.replace(/\s+family$/i, "").trim() || fam;
  }
  if (/\bfamily\b/i.test(fam) || /&|\band\b/i.test(fam)) return fam;
  return fam + " & Family";
}

// ------------------------------------------------------------------ reminder email (daily trigger)
/**
 * Runs every morning (~9 AM, trigger made by `setup`) but sends only ONE reminder per guest:
 * 2 days before the reception (Thursday 18 February), or 1 day before (Friday 19 February) for anyone
 * who replied after that. Only families marked Coming = Yes with a valid email. The date it went is
 * written in "Reminder sent", so nobody gets it twice. Sent from SENDER_EMAIL only.
 */
function sendReminders() {
  var days = daysUntilEvent_();
  if (days > REMIND_FROM_DAYS || days < REMIND_UNTIL_DAYS) return;
  if (!senderOk_()) return;
  var sh = sheet_();
  var data = sh.getDataRange().getValues();
  var sent = 0;
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    var email = String(r[COL.Email - 1] || "").trim();
    if (r[COL.Coming - 1] !== "Yes" || !validEmail_(email) || r[COL["Reminder sent"] - 1]) continue;
    if (MailApp.getRemainingDailyQuota() < 1) break; // Gmail's daily limit: the rest go tomorrow
    try {
      sendReminderMail_(email, r, days);
      sh.getRange(i + 1, COL["Reminder sent"]).setValue(new Date());
      sent++;
    } catch (e) {
      Logger.log("Reminder to " + email + " failed: " + e);
    }
  }
  Logger.log("Reminders sent: " + sent + " (" + days + " day(s) before)");
}

/** The script must run as SENDER_EMAIL (Gmail always sends as the account running the script). */
function senderOk_() {
  var me = "";
  try {
    me = String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
  } catch (e) { /* not available: let it send */ }
  if (me && me !== SENDER_EMAIL.toLowerCase()) {
    Logger.log("✗ This script is running as " + me + ", not " + SENDER_EMAIL + ". Open the Sheet as " + SENDER_EMAIL +
      ", paste the script there and run setup, so the emails come from that address. Nothing was sent.");
    return false;
  }
  return true;
}

function sendReminderMail_(to, r, days) {
  var m = reminder_(r, days);
  MailApp.sendEmail({ to: to, subject: m.subject, body: m.text, htmlBody: m.html, name: SENDER_NAME, replyTo: SENDER_EMAIL });
}

/** Whole days from today to the reception, counted on Sri Lanka dates (independent of the project time zone). */
function daysUntilEvent_() {
  var key = function (d) {
    return Utilities.formatDate(d, "Asia/Colombo", "yyyy-MM-dd");
  };
  var toUtc = function (k) {
    var p = k.split("-");
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  };
  return Math.round((toUtc(key(new Date(EVENT.dateIso))) - toUtc(key(new Date()))) / 86400000);
}

/**
 * Run by hand to check the reminder is ready: who the script runs as, the daily triggers, Gmail's
 * remaining quota, and how many guests will get it. Sends nothing. (Execution log.)
 */
function checkReminders() {
  var me = "";
  try { me = Session.getEffectiveUser().getEmail(); } catch (e) { /* ignore */ }
  Logger.log(
    me.toLowerCase() === SENDER_EMAIL.toLowerCase()
      ? "✓ Emails will be sent from " + SENDER_EMAIL + " (as " + SENDER_NAME + ")."
      : "✗ This script runs as " + (me || "an unknown account") + ", not " + SENDER_EMAIL + ": reminders will NOT be sent.",
  );
  var handlers = ScriptApp.getProjectTriggers().map(function (t) {
    return t.getHandlerFunction();
  });
  Logger.log(handlers.indexOf("sendReminders") >= 0 ? "✓ Daily reminder check is on (about 9 AM)." : "✗ No reminder trigger: run setup once.");
  Logger.log(handlers.indexOf("sendDigest") >= 0 ? "✓ Daily summary email to you is on (about " + DIGEST_HOUR + ":00)." : "✗ No summary trigger: run setup once.");
  Logger.log("Days until the reception: " + daysUntilEvent_() + ". The reminder goes " + REMIND_FROM_DAYS + " days before (Thu 18 Feb); late replies get it " + REMIND_UNTIL_DAYS + " day before (Fri 19 Feb).");
  Logger.log("Emails Gmail will still send today: " + MailApp.getRemainingDailyQuota());
  var data = sheet_().getDataRange().getValues();
  var due = 0, done = 0, noEmail = 0;
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    if (r[COL.Coming - 1] !== "Yes") continue;
    if (!validEmail_(r[COL.Email - 1])) noEmail++;
    else if (r[COL["Reminder sent"] - 1]) done++;
    else due++;
  }
  Logger.log("Coming with an email: " + due + " will get the reminder, " + done + " already got it.");
  Logger.log("Coming without an email (remind them on WhatsApp): " + noEmail);
}

/** Run by hand: sends ONE sample reminder (a family of 3 at table 5) to SENDER_EMAIL. */
function testReminder() {
  if (!senderOk_()) return;
  var fake = [];
  fake[COL.Family - 1] = "Thanushan";
  fake[COL.People - 1] = 3;
  fake[COL.Veg - 1] = 2;
  fake[COL["Non-veg"] - 1] = 1;
  fake[COL.Table - 1] = "5";
  sendReminderMail_(SENDER_EMAIL, fake, 2);
  Logger.log("Sample reminder sent to " + SENDER_EMAIL + ".");
}
/** Same, for one person (to see the individual wording). */
function testReminderOnePerson() {
  if (!senderOk_()) return;
  var fake = [];
  fake[COL.Family - 1] = "Thanushan";
  fake[COL.People - 1] = 1;
  fake[COL.Veg - 1] = 0;
  fake[COL["Non-veg"] - 1] = 1;
  sendReminderMail_(SENDER_EMAIL, fake, 1);
  Logger.log("Sample reminder (one person) sent to " + SENDER_EMAIL + ".");
}

/** { subject, html, text } for one guest row. Wording follows the WhatsApp invitation. */
function reminder_(r, days) {
  var people = parseInt(r[COL.People - 1], 10) || 1;
  var veg = parseInt(r[COL.Veg - 1], 10) || 0;
  var nonveg = r[COL["Non-veg"] - 1] === "" || r[COL["Non-veg"] - 1] == null ? people - veg : parseInt(r[COL["Non-veg"] - 1], 10) || 0;
  var many = people > 1;
  var who = greeting_(r[COL.Family - 1], people, r[COL["Replied as"] - 1]);
  var when = days === 1 ? "tomorrow" : days === 2 ? "this Saturday" : "on " + EVENT.dateText;
  var kicker = days === 1 ? "See you tomorrow" : days === 2 ? "See you this Saturday" : "See you soon";
  var you = many ? "you and your family" : "you";
  var food = many
    ? [veg ? veg + " vegetarian" : "", nonveg ? nonveg + " non-vegetarian" : ""].filter(String).join(", ")
    : veg ? "vegetarian" : "non-vegetarian";
  var guests = people + (many ? " guests" : " guest") + " · " + food;
  var table = String(r[COL.Table - 1] || "").trim().replace(/^table\s*/i, "");
  var tableLine = table
    ? "Your table: " + table + " (you can also scan the QR code at the entrance)"
    : "Your table: please scan the QR code at the entrance to find it";
  var subject = (days === 1 ? "See you tomorrow!" : "See you this Saturday!") + " Reception of Rohit Reddy & Gayathiri";

  var p1 = "With immense joy and pleasure, we, Mr. & Mrs. Mayuran, look forward to welcoming " + you +
    " " + when + " as we celebrate the reception of our beloved daughter, Gayathiri and Rohit Reddy.";
  var p2 = "Your gracious presence and blessings will make the celebration even more memorable. Here is everything you need for the evening:";
  var p3 = "If your plans have changed, please let us know as soon as possible by updating your RSVP on the invitation, or call us:";

  // ---- plain text (shown by email apps that don't display HTML)
  var text =
    "Dear " + who + ",\n\n" + p1 + " ❤️\n\n" + p2 + "\n\n" +
    "Date: " + EVENT.dateText + "\n" +
    "Time: " + EVENT.timeText + ", followed by dinner\n" +
    "Venue: " + EVENT.place + ", " + EVENT.address + "\n" +
    "Your reply: " + guests + "\n" +
    tableLine + "\n\n" +
    "Directions: " + EVENT.mapsUrl + "\n" +
    "Invitation: " + EVENT.siteUrl + "\n\n" +
    p3 + "\n" + EVENT.contacts.map(function (c) { return c[0] + " – " + c[1]; }).join("\n") + "\n\n" +
    NO_GIFTS + "\n\n" +
    "With warm regards and love,\n" + SENDER_NAME + "\n" + EVENT.hosts;

  // ---- HTML
  var gold = "#a87a1f", wine = "#5a1d3a", ink = "#4a2233", soft = "#8b6878";
  var row = function (icon, label, value) {
    return '<tr><td style="padding:8px 10px 8px 0;vertical-align:top;font-size:20px;width:30px">' + icon + "</td>" +
      '<td style="padding:8px 0;vertical-align:top"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:' + gold + '">' + label + "</div>" +
      '<div style="font-size:17px;line-height:1.45;color:' + ink + '">' + value + "</div></td></tr>";
  };
  var btn = function (href, label, solid) {
    return '<a href="' + href + '" style="display:inline-block;margin:6px;padding:12px 22px;border-radius:999px;text-decoration:none;font-size:15px;' +
      (solid ? "background:#c2477c;color:#ffffff" : "border:1px solid #c2477c;color:#c2477c") + '">' + label + "</a>";
  };
  var html =
    '<div style="background:#f6efe6;padding:24px 12px">' +
    '<div style="font-family:Georgia,\'Times New Roman\',serif;color:' + ink + ';max-width:560px;margin:0 auto;background:#fffbf6;border:1px solid #e9d2a0;border-radius:18px;overflow:hidden">' +
    '<div style="height:6px;background:linear-gradient(90deg,#e8a33d,#c2477c,#e8a33d)"></div>' +
    '<div style="padding:28px 26px 8px;text-align:center">' +
    '<div style="font-size:12px;letter-spacing:4px;text-transform:uppercase;color:' + gold + '">' + kicker + "</div>" +
    '<div style="font-size:30px;color:' + wine + ';margin:10px 0 2px">Rohit Reddy &amp; Gayathiri</div>' +
    '<div style="font-size:15px;font-style:italic;color:' + soft + '">Reception · ' + EVENT.dateText + "</div>" +
    '<div style="color:' + gold + ';font-size:18px;margin:14px 0 0">❦</div></div>' +
    '<div style="padding:8px 28px 4px;font-size:17px;line-height:1.6">' +
    "<p>Dear " + esc_(who) + ",</p>" +
    "<p>" + esc_(p1) + " ❤️</p>" +
    "<p>" + esc_(p2) + "</p></div>" +
    '<div style="margin:6px 22px 14px;padding:10px 18px;background:#ffffff;border:1px solid #f0e2c4;border-radius:14px">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">' +
    row("📅", "Date", EVENT.dateText) +
    row("🕕", "Time", EVENT.timeText + ", followed by dinner") +
    row("📍", "Venue", esc_(EVENT.place) + "<br>" + esc_(EVENT.address)) +
    row("👥", "Your reply", esc_(guests)) +
    row("🪑", "Your table", table ? "<b>" + esc_(table) + "</b><br><span style=\"font-size:14px;color:" + soft + "\">You can also scan the QR code at the entrance.</span>" : "Please scan the QR code at the entrance to find your table.") +
    "</table></div>" +
    '<div style="text-align:center;padding:2px 16px 10px">' + btn(EVENT.mapsUrl, "Get directions", true) + btn(EVENT.siteUrl, "Open the invitation", false) + "</div>" +
    '<div style="padding:4px 28px 0;font-size:15px;line-height:1.6;color:' + ink + '"><p>' + esc_(p3) + "</p>" +
    '<p style="margin-top:-6px">' + EVENT.contacts.map(function (c) {
      return esc_(c[0]) + ' – <a href="tel:' + c[1].replace(/\s/g, "") + '" style="color:#c2477c;text-decoration:none">' + esc_(c[1]) + "</a>";
    }).join("<br>") + "</p></div>" +
    '<div style="margin:10px 22px 0;padding:12px 16px;background:#fff3e3;border-radius:12px;text-align:center;font-style:italic;color:' + wine + ';font-size:15px">🙏 ' + esc_(NO_GIFTS) + "</div>" +
    '<div style="padding:18px 28px 26px;font-size:16px;line-height:1.6">With warm regards and love,<br><b style="color:' + wine + '">' + esc_(SENDER_NAME) + "</b><br>" +
    '<span style="font-size:14px;color:' + soft + '">' + esc_(EVENT.hosts) + "</span></div>" +
    '<div style="padding:12px 20px;border-top:1px solid #f0e2c4;text-align:center;font-size:12px;color:' + soft + '">You are receiving this because you replied to our invitation with this email address.</div>' +
    "</div></div>";
  return { subject: subject, html: html, text: text };
}

// ------------------------------------------------------------------ phone & email checks (same rules as src/lib/phone.js)
/** National-number rules per country code (no leading 0). Other codes: 8–15 digits in total. */
var PHONE_RULES = {
  "94": /^[1-9]\d{8}$/, "91": /^[2-9]\d{9}$/, "44": /^[1-9]\d{8,9}$/, "61": /^[2-478]\d{8}$/,
  "1": /^[2-9]\d{2}[2-9]\d{6}$/, "971": /^(5\d{8}|[2-9]\d{7})$/, "974": /^[3-7]\d{7}$/,
  "966": /^(5\d{8}|1\d{7})$/, "965": /^[569]\d{7}$/, "968": /^[279]\d{7}$/, "65": /^[3689]\d{7}$/,
  "60": /^(1\d{8,9}|[3-9]\d{7,8})$/, "64": /^[2-9]\d{7,9}$/, "49": /^[1-9]\d{6,11}$/,
  "33": /^[1-9]\d{8}$/, "41": /^[1-9]\d{8}$/, "31": /^[1-9]\d{8}$/,
};
function junkNumber_(d) {
  if (/^(\d)\1+$/.test(d)) return true;
  return d.length >= 7 && ("01234567890123456789".indexOf(d) >= 0 || "98765432109876543210".indexOf(d) >= 0);
}
/**
 * "+94 771234567" / "0771234567" / "0094…" → "+94 771234567"; "" when it isn't a real-looking number.
 * Local forms: a leading 0 means Sri Lanka; 10 digits starting 6–9 without a code means India.
 */
function normPhone_(p) {
  var s = String(p || "").trim();
  var d = digits_(s);
  var intl = s.charAt(0) === "+" || d.indexOf("00") === 0;
  if (d.indexOf("00") === 0) d = d.slice(2);
  if (!intl) {
    if (d.length === 10 && d.charAt(0) === "0") d = "94" + d.slice(1);
    else if (d.length === 9) d = "94" + d;
    else if (d.length === 10 && /^[6-9]/.test(d)) d = "91" + d;
    else return "";
  }
  var codes = Object.keys(PHONE_RULES).sort(function (a, b) { return b.length - a.length; });
  for (var i = 0; i < codes.length; i++) {
    if (d.indexOf(codes[i]) === 0) {
      var n = d.slice(codes[i].length).replace(/^0/, "");
      return PHONE_RULES[codes[i]].test(n) && !junkNumber_(n) ? "+" + codes[i] + " " + n : "";
    }
  }
  return d.length >= 8 && d.length <= 15 && !junkNumber_(d.slice(-9)) ? "+" + d : "";
}
function validEmail_(e) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(String(e || "").trim());
}

// ------------------------------------------------------------------ helpers
function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET);
  if (!sh) throw new Error("Run setup first");
  return sh;
}
function digits_(s) {
  return String(s == null ? "" : s).replace(/\D/g, "");
}
function esc_(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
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
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
