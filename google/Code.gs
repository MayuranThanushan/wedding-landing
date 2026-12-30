/**
 * Rohit Reddy & Gayathiri — reception backend (Google Apps Script).
 *
 * One Google Sheet is the whole "admin":
 *   Guests    – YOU list every invited family (name, phone number(s), seats). The website finds the
 *               family by phone number, caps the reply at their seats and writes the answer on their row.
 *               Each row has a WhatsApp link (invite, then each reminder when it is due) and a
 *               colour-coded Status.
 *   Tables    – your tables and seats; Used / Free update live. Assigning a family to a table that
 *               has no room is undone with a message.
 *   Unmatched – replies whose phone number isn't on the guest list (with what they tried to send, so
 *               nothing is lost; call them back). Families are matched by phone number only.
 *   RSVPs     – (sites that were live before the guest list) the old replies tab. It is only ever READ:
 *               `importOldRsvps` copies those families into Guests.
 *   Summary   – invites, coming (veg / non-veg), not coming, no reply, and seats left in the hall,
 *               in families and in seats.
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
var FINAL_COUNT_FROM = "2027-02-17"; // final numbers to the caterer: from this date online replies can only reduce or cancel (no new "coming")
var REPLIES_CLOSE_ON = "2027-02-20"; // the reception day: from this date the online form is closed ("please call us")
var LOCK_INCREASES_FROM = "2027-01-30"; // from this Sri Lanka date, families who already replied can't add people (they can still reduce or cancel)
var DEFAULT_SEATS = 2; // used when a family's Seats cell is left empty
var VENUE_SEATS = 175; // how many guests the hall holds (Summary tab: seats still free to fill)
// Three reminders (WhatsApp tap-to-send links in the Sheet; emails go automatically at ~9 AM):
//   1. Reply reminder – families who haven't replied yet. WhatsApp only, from this date:
var WA_REPLY_FROM = "2027-01-16";
//   2. Event reminder – families coming. WhatsApp link from this date; email 3 days before (Wed 17 Feb),
//      and families who reply later still get it up to 1 day before (Fri 19 Feb):
var WA_EVENT_FROM = "2027-02-17";
var REMIND_FROM_DAYS = 3;
var REMIND_UNTIL_DAYS = 1;
//   3. Thank-you + photo upload – families who said they were coming. WhatsApp link and email from:
var WA_THANKS_FROM = "2027-02-21"; // email goes the day after (Sun 21 Feb), or up to 3 days later if missed
var SENDER_EMAIL = "mayuranthanushan@gmail.com"; // the Google account this script must run as; emails go out from it
var SENDER_NAME = "Mr. & Mrs. Mayuran";
var DIGEST_HOUR = 20; // your daily summary email, ~8 PM
// Guest photos: PRIVATE Drive folder (only you, plus anyone you share it with yourself). Uploads are accepted
// only from numbers on the guest list, only between these Sri Lanka dates, up to PHOTO_LIMIT per family.
var PHOTOS_FROM = "2027-02-20"; // the day of the reception
var PHOTOS_UNTIL = "2027-03-31";
var PHOTO_LIMIT = 150;
var NO_GIFTS =
  "Your blessings are the greatest gift to us; we kindly request no boxed gifts.";

var SHEET = "Guests";
var HEADERS = [
  "Family", // you
  "Phone", // you: one or more numbers, separated by commas (e.g. "077 123 4567, 071 765 4321")
  "Seats", // you: how many people this family is invited as
  "Sent", // you: tick after sending the invite
  "WhatsApp", // automatic: tap to send the invite, or the reminder that is due (message filled in)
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
  "Reminder email", // date the event-reminder email went
  "Replied as", // the name the guest typed (if any)
  "Thank-you email", // date the thank-you email went
  "WA reply reminder", // you: tick after sending reminder 1 on WhatsApp
  "WA event reminder", // you: tick after sending reminder 2 on WhatsApp
  "WA thank-you", // you: tick after sending the thank-you on WhatsApp
];
var WA_TICKS = ["WA reply reminder", "WA event reminder", "WA thank-you"];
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
  WA_TICKS.forEach(function (h) {
    sh.getRange(2, COL[h], Math.min(rows, 999), 1).insertCheckboxes();
  });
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
  sh.getRange(1, COL.WhatsApp, sh.getMaxRows(), 2)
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
  makePrivate_(folder); // guests' photos are never public
  buildSummary_(folder.getUrl());
  photoLog_();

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
  var ui = SpreadsheetApp.getUi();
  ui.createMenu("Reception")
    .addItem("Refresh WhatsApp links", "refreshInviteLinks")
    .addSubMenu(
      ui.createMenu("WhatsApp column shows…")
        .addItem("By date (normal)", "waByDate")
        .addItem("Invites", "waShowInvite")
        .addItem("1. Reply reminders (from 16 Jan)", "waShowReply")
        .addItem("2. Event reminders (from 17 Feb)", "waShowEvent")
        .addItem("3. Thank-you messages (from 21 Feb)", "waShowThanks"),
    )
    .addItem("Rebuild the Summary tab", "rebuildSummary")
    .addItem("Email me today's summary now", "sendDigestNow")
    .addItem("Make the photos folder private", "lockPhotos")
    .addItem("Check reminders (sends nothing)", "checkReminders")
    .addItem("Copy replies from the old RSVPs tab", "importOldRsvps")
    .addToUi();
}

// ------------------------------------------------------------------ Summary tab
/** Menu: redraws the Summary tab. Only the Summary tab changes; it holds formulas that read Guests. */
function rebuildSummary() {
  var id = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
  var url = "";
  try {
    url = id ? DriveApp.getFolderById(id).getUrl() : "";
  } catch (e) {}
  buildSummary_(url);
}

/**
 * The Summary tab: invites, replies (coming → veg / non-veg) and seats left in the hall, each as families
 * and as seats. Live formulas on the Guests tab, so it updates by itself as replies come in.
 */
function buildSummary_(photosUrl) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sum = ss.getSheetByName("Summary") || ss.insertSheet("Summary", 3);
  sum.getRange(1, 1, sum.getMaxRows(), sum.getMaxColumns()).breakApart();
  sum.clear();
  sum.setConditionalFormatRules([]);

  var F = "Guests!$F$2:$F";
  var seats = // a family's invited seats; empty or invalid cells count as DEFAULT_SEATS, like the website
    "IF(ISNUMBER(Guests!$C$2:$C),IF(Guests!$C$2:$C>=1,Guests!$C$2:$C," + DEFAULT_SEATS + ")," + DEFAULT_SEATS + ")";
  var fam = function (s) { return '=COUNTIF(' + F + ',"' + s + '")'; };
  var seatsOf = function (s) { return '=ARRAYFORMULA(SUMPRODUCT((' + F + '="' + s + '")*' + seats + "))"; };
  var people = function (col) { return '=SUMIFS(Guests!$' + col + '$2:$' + col + "," + F + ',"' + STATUS.coming + '")'; };

  //            label                         families                  seats / people                 hint
  var rows = [
    ["Reception summary", "", "", ""], // 1
    ["Updates by itself as families reply. The hall holds " + VENUE_SEATS + " seats.", "", "", ""], // 2
    ["", "", "", ""], // 3
    ["INVITES", "Families", "Seats", ""], // 4
    ["Invites sent", '=COUNTIFS(Guests!$A$2:$A,"<>",' + F + ',"<>' + STATUS.notSent + '")',
      '=ARRAYFORMULA(SUMPRODUCT((Guests!$A$2:$A<>"")*(' + F + '<>"' + STATUS.notSent + '")*' + seats + "))",
      "Seats offered in those invites"], // 5
    ["Not sent yet", fam(STATUS.notSent), seatsOf(STATUS.notSent), "On the guest list, invite not sent"], // 6
    ["", "", "", ""], // 7
    ["REPLIES", "Families", "Seats", ""], // 8
    ["Coming", fam(STATUS.coming), people("J"), "People confirmed"], // 9
    ["      Vegetarian", "", people("K"), "Meals"], // 10
    ["      Non-vegetarian", "", people("L"), "Meals"], // 11
    ["Not coming", fam(STATUS.notComing), seatsOf(STATUS.notComing), "Seats they gave back"], // 12
    ["No reply yet", fam(STATUS.waiting), seatsOf(STATUS.waiting), "Seats kept for them until they reply"], // 13
    ["", "", "", ""], // 14
    ["SEATS IN THE HALL", "", "Seats", ""], // 15
    ["Hall capacity", "", VENUE_SEATS, ""], // 16
    ["Taken by guests coming", "", "=D9", ""], // 17
    ["Kept for families yet to reply", "", "=D13", ""], // 18
    ["Seats free to fill", "", "=D16-D17-D18", "You can still invite this many people"], // 19
    ["", "", "", ""], // 20 bar
    ["", "", "", ""], // 21
    [photosUrl ? "Guest photos folder (private)" : "", "", "", photosUrl || ""], // 22
  ];
  sum.getRange(1, 2, rows.length, 4).setValues(rows);

  // Layout
  sum.setHiddenGridlines(true);
  sum.setColumnWidth(1, 24);
  sum.setColumnWidth(2, 280);
  sum.setColumnWidth(3, 110);
  sum.setColumnWidth(4, 110);
  sum.setColumnWidth(5, 290);
  sum.getRange(1, 2, rows.length, 4).setFontFamily("Arial").setFontSize(11).setVerticalAlignment("middle");
  sum.setRowHeights(1, rows.length, 30);
  sum.getRange("C4:D22").setHorizontalAlignment("center").setNumberFormat("0");
  sum.getRange("E4:E22").setFontColor("#777777").setFontStyle("italic").setFontSize(10);

  sum.getRange("B1:E1").merge().setFontSize(20).setFontWeight("bold").setFontColor("#7a1f3d");
  sum.setRowHeight(1, 44);
  sum.getRange("B2:E2").merge().setFontColor("#777777").setFontStyle("italic");

  // Section headers
  ["B4:E4", "B8:E8", "B15:E15"].forEach(function (a) {
    sum.getRange(a).setBackground("#7a1f3d").setFontColor("#ffffff").setFontWeight("bold").setFontSize(10);
  });
  var band = function (from, to, bg, fg, bold) { // label + numbers coloured; hint (column E) stays grey
    sum.getRange("B" + from + ":E" + to).setBackground(bg);
    sum.getRange("B" + from + ":D" + to).setFontColor(fg).setFontWeight(bold ? "bold" : "normal");
  };
  band(5, 5, "#e3edfb", "#1f4e8c", true); // invites sent: blue
  band(6, 6, "#f3f3f3", "#777777", false); // not sent: light grey
  band(9, 9, "#d9f2df", "#1d6b34", true); // coming: green
  band(10, 11, "#effaf2", "#1d6b34", false); // veg / non-veg: pale green
  band(12, 12, "#eeeeee", "#555555", true); // not coming: grey
  band(13, 13, "#fff1cc", "#8a5a00", true); // no reply yet: amber
  band(16, 18, "#fafafa", "#333333", false);
  sum.getRange("C5:D18").setFontSize(13);

  // The answer: seats free. Green, or red "over by …" when more are coming/kept than the hall holds.
  var f19 = sum.getRange("B19:D19").setFontWeight("bold").setFontSize(13);
  sum.getRange("D19").setFontSize(18).setNumberFormat('0;"over by "0;0');
  sum.setRowHeight(19, 44);
  sum.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied("=$D$19<0").setBackground("#fde0e0").setFontColor("#9b1030").setRanges([f19]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied("=$D$19>=0").setBackground("#d9f2df").setFontColor("#1d6b34").setRanges([f19]).build(),
  ]);
  sum.getRange("B19:E19").setBorder(true, true, true, true, false, false, "#7a1f3d", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // Bar: how full the hall is (green = coming, amber = kept for no reply, empty = free)
  sum.getRange("B20:D20").merge();
  sum.getRange("B20").setFormula(
    '=SPARKLINE({D17,D18},{"charttype","bar";"max",MAX(D16,D17+D18);"color1","#2e9e57";"color2","#e8a317"})');
  sum.getRange("E20").setValue("Green: coming · Amber: kept for no reply · Empty: free");
  sum.setRowHeight(20, 26);

  // Light dividers between rows
  [[5, 6], [9, 13], [16, 18]].forEach(function (x) {
    sum.getRange(x[0], 2, x[1] - x[0] + 1, 4)
      .setBorder(null, null, true, null, null, true, "#dddddd", SpreadsheetApp.BorderStyle.SOLID);
  });

  if (photosUrl) {
    sum.getRange("B22:E22").setFontColor("#999999").setFontSize(9).setFontStyle("normal");
    sum.getRange("E22").setHorizontalAlignment("left");
  }
}

// ------------------------------------------------------------------ web app entry points
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === "table") return json_(findTable_(p.q));
  return json_({ ok: true }); // (the photos folder link is never given out)
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "bad_request" });
  }
  if (body.action === "upload") {
    // photos don't take the lock: a guest uploading 30 photos at the reception mustn't hold up anyone else
    try {
      return json_(savePhoto_(body));
    } catch (err) {
      return json_({ ok: false, error: String((err && err.message) || err) });
    }
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: "busy" });
  try {
    if (body.action === "lookup") return json_(lookup_(body));
    if (body.action === "rsvp") return json_(saveRsvp_(body));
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
function isFinal_() {
  return colomboToday_() >= FINAL_COUNT_FROM;
}
function repliesClosed_() {
  return colomboToday_() >= REPLIES_CLOSE_ON;
}
/** The most people this family may reply with right now. */
function maxPeople_(r, locked) {
  var seats = seatsOf_(r);
  if (!locked) return seats;
  var coming = r[COL.Coming - 1];
  if (coming === "Yes")
    return Math.min(seats, parseInt(r[COL.People - 1], 10) || seats);
  if (coming === "No") return 0; // after the lock date, changing "No" to "Yes" needs a call
  if (isFinal_()) return 0; // final count sent: a family that never replied can only say "No" online
  return seats; // never replied: their seats were held for them, so they can still reply in full
}
/**
 * The secret code in each family's personal link (?p=…&k=…). Only a request carrying the right code is
 * told the family's name, so guessing phone numbers on the site reveals nothing. Made from the number and
 * a random secret kept in this script (INVITE_SECRET).
 */
function inviteKey_(phone) {
  var key = digits_(firstPhone_(phone)).slice(-9);
  if (key.length < 8) return "";
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("INVITE_SECRET");
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("INVITE_SECRET", secret);
  }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(key, secret)).replace(/[=_-]/g, "").slice(0, 10);
}
function keyOk_(phone, k) {
  return !!k && String(k) === inviteKey_(phone);
}
/** Seats a family takes at their table: confirmed people, or their full allowance until they reply. */
function seatsNeeded_(r) {
  var coming = r[COL.Coming - 1];
  if (coming === "Yes") return parseInt(r[COL.People - 1], 10) || 0;
  if (coming === "No") return 0;
  return seatsOf_(r);
}

/**
 * Does a typed name fit the Family cell? Used ONLY to choose a greeting (never to accept or refuse a
 * reply): at least one word must match a word of the cell ("Ravi Kumar" fits "Kumar Family"; a small typo
 * is forgiven). Titles and "family" are ignored.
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

/**
 * The family for this phone number, or null (and the attempt is written to Unmatched).
 * Matched on the phone number ONLY: names are typed in too many ways to be checked reliably.
 */
function matchGuest_(sh, phone, name, lang, tried) {
  var g = findGuest_(sh, phone);
  if (g) return g;
  logUnmatched_(phone, name, "Number not on the guest list", tried || "", lang);
  return null;
}

/** Step 1 of the RSVP: find the family by phone number (the personal invite link fills it in). */
function lookup_(b) {
  if (repliesClosed_()) return { ok: false, error: "closed" };
  var phone = normPhone_(b.phone);
  var name = clean_(b.name, 80);
  if (!phone) return { ok: false, error: "phone" };
  var g = matchGuest_(sheet_(), phone, name, clean_(b.lang, 5), "(only looked up)");
  if (!g) return { ok: true, found: false };
  var mine = keyOk_(phone, b.k); // opened from their own invite link
  var r = g.r;
  var locked = isLocked_();
  var coming = r[COL.Coming - 1];
  return {
    ok: true,
    found: true,
    family: mine ? displayFamily_(r[COL.Family - 1]) : "", // the name only for their own link
    seats: seatsOf_(r),
    max: maxPeople_(r, locked),
    locked: locked,
    final: isFinal_(),
    reply:
      coming === "Yes" || coming === "No"
        ? {
            coming: coming === "Yes",
            people: parseInt(r[COL.People - 1], 10) || 0,
            veg: parseInt(r[COL.Veg - 1], 10) || 0,
            email: mine ? String(r[COL.Email - 1] || "") : "", // never shown to a guessed number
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
  if (repliesClosed_()) return { ok: false, error: "closed" };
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
    return { ok: false, error: isFinal_() ? "final" : isLocked_() && max < seatsOf_(g.r) ? "locked" : "too_many", max: max };
  var now = new Date();
  var first = g.r[COL["First reply"] - 1] || now;
  sh.getRange(g.row, COL.Coming, 1, REPLY_COLS).setValues([
    [
      coming ? "Yes" : "No",
      people,
      veg,
      people - veg,
      email || String(g.r[COL.Email - 1] || ""), // left empty (or mistyped): keep the email we already have
      clean_(b.lang, 5),
      phone,
      first,
      now,
    ],
  ]);
  if (name) sh.getRange(g.row, COL["Replied as"]).setValue(name);
  setInviteLink_(sh, g.row, sh.getRange(g.row, 1, 1, HEADERS.length).getValues()[0]); // e.g. the reply reminder is no longer due
  return { ok: true, family: keyOk_(phone, b.k) ? displayFamily_(g.r[COL.Family - 1]) : "", emailDropped: !!b.email && !email };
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
        // written in pieces so the automatic WhatsApp / Status columns are left alone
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

// ------------------------------------------------------------------ WhatsApp: invite + 3 reminders (tap to send)
/**
 * Each row's WhatsApp cell is a link that opens WhatsApp with the right message already typed, to send
 * from your own phone. It shows what is due for that family today:
 *   until 15 Jan          – "Invite"              (every family; for re-sending too)
 *   from WA_REPLY_FROM    – "Reply reminder"      (invite sent, no reply yet, "WA reply reminder" not ticked)
 *   from WA_EVENT_FROM    – "Event reminder"      (Coming = Yes, "WA event reminder" not ticked)
 *   from WA_THANKS_FROM   – "Thank-you"           (Coming = Yes, "WA thank-you" not ticked)
 * While a reminder is on, families whose invite isn't sent yet still show "Invite". An empty cell means
 * nothing is due. Tick the WA column after sending and the row clears. The links refresh every morning,
 * when you edit a row, and when a family replies. (No emojis: they don't survive WhatsApp links.)
 */
var INVITE_LINK_WITH_PHONE = true; // links carry the family's number (?p=…) so their RSVP form opens directly

/** The number in wa.me format: first number in the cell, local 0 → 94 (Sri Lanka). */
function waNumber_(cell) {
  var d = digits_(firstPhone_(cell));
  if (d.length === 9) return "94" + d; // the Sheet dropped the leading 0
  if (d.charAt(0) === "0") return "94" + d.slice(1);
  return d;
}
function firstPhone_(cell) {
  return String(cell || "").split(/[,;\/|]|\bor\b/i)[0];
}
/** The family's own invitation link; hash "rsvp" / "photos" jumps to that part of the page. */
function personalLink_(phoneCell, hash) {
  var local = digits_(firstPhone_(phoneCell));
  var q = INVITE_LINK_WITH_PHONE && local ? "?p=" + local + "&k=" + inviteKey_(phoneCell) : "";
  return EVENT.siteUrl + "/" + q + (hash ? "#" + hash : "");
}
function colomboToday_() {
  return Utilities.formatDate(new Date(), "Asia/Colombo", "yyyy-MM-dd");
}
/** Which reminder is on today: "", "reply", "event" or "thanks" (the menu can force one for testing). */
function waStage_() {
  var forced = PropertiesService.getScriptProperties().getProperty("WA_STAGE");
  if (forced) return forced === "invite" ? "" : forced;
  var d = colomboToday_();
  if (d >= WA_THANKS_FROM) return "thanks";
  if (d >= WA_EVENT_FROM) return "event";
  if (d >= WA_REPLY_FROM) return "reply";
  return "";
}

function inviteMessage_(family, seats, phoneCell) {
  return (
    "Dear " + greeting_(family, seats, "") + "\n\n" +
    "With immense joy and pleasure, we, Mr. & Mrs. Mayuran, cordially invite you" + (seats > 1 ? " and your family" : "") +
    " to join us in celebrating the reception of our beloved daughter, Gayathiri and Rohit Reddy.\n\n" +
    "Your gracious presence and blessings would make the celebration even more memorable.\n\n" +
    "Kindly open your invitation and RSVP through the link below:\n\n" +
    personalLink_(phoneCell) + "\n\n" +
    "With warm regards and love."
  );
}
/** Reminder 1: invite sent, no reply yet. */
function replyReminderMessage_(family, seats, phoneCell) {
  var by = colomboToday_() <= LAST_REPLY_DAY_ ? "by " + EVENT.replyBy : "at your earliest convenience";
  return (
    "Dear " + greeting_(family, seats, "") + "\n\n" +
    "This is a gentle reminder from Mr. & Mrs. Mayuran about the reception of our beloved daughter, Gayathiri and Rohit Reddy, on " +
    EVENT.dateText + " at " + EVENT.timeText.replace(/ onwards$/, "") + ", at " + EVENT.place + ", Colombo.\n\n" +
    "We would be grateful if you could let us know " + by + " whether you" + (seats > 1 ? " and your family" : "") +
    " will be able to join us, so that we can make the arrangements. It only takes a minute:\n\n" +
    personalLink_(phoneCell, "rsvp") + "\n\n" +
    "With warm regards and love,\nMr. & Mrs. Mayuran"
  );
}
var LAST_REPLY_DAY_ = "2027-01-20"; // EVENT.replyBy as a date
/** Reminder 2: families coming. */
function eventReminderMessage_(r) {
  var people = parseInt(r[COL.People - 1], 10) || 1;
  var days = daysUntilEvent_();
  var when = days === 1 ? "tomorrow, " : days >= 2 && days <= 6 ? "this Saturday, " : "on ";
  var table = String(r[COL.Table - 1] || "").trim().replace(/^table\s*/i, "");
  return (
    "Dear " + greeting_(r[COL.Family - 1], people, r[COL["Replied as"] - 1]) + "\n\n" +
    "We are delighted that you" + (people > 1 ? " and your family" : "") + " will be joining us " + when + EVENT.dateText.replace(/^Saturday, /, "") +
    ", to celebrate the reception of our beloved daughter, Gayathiri and Rohit Reddy.\n\n" +
    "Time: " + EVENT.timeText + ", followed by dinner\n" +
    "Venue: " + EVENT.place + ", " + EVENT.address + "\n" +
    "Your reply: " + people + (people > 1 ? " guests" : " guest") + "\n" +
    (table ? "Your table: " + table + "\n" : "") +
    "Directions: " + EVENT.mapsUrl + "\n\n" +
    "If your plans have changed and you are no longer able to come, kindly mark \"Not coming\" (or change the number of guests) on your invitation, so that we can adjust the arrangements:\n\n" +
    personalLink_(r[COL.Phone - 1], "rsvp") + "\n\n" +
    NO_GIFTS + "\n\n" +
    "We look forward to seeing you. With warm regards and love,\nMr. & Mrs. Mayuran"
  );
}
/** Reminder 3: thank-you + photos (everyone who said they were coming, so the wording fits all). */
function thanksMessage_(r) {
  var people = parseInt(r[COL.People - 1], 10) || 1;
  return (
    "Dear " + greeting_(r[COL.Family - 1], people, r[COL["Replied as"] - 1]) + "\n\n" +
    "Thank you so much for being part of the reception of our beloved daughter, Gayathiri and Rohit Reddy. " +
    "Your love and blessings made the evening truly special for our family.\n\n" +
    "If you took any photos at the reception, we would love to see them. You can share them with us privately on the invitation here:\n\n" +
    EVENT.siteUrl + "/#photos\n\n" +
    "With heartfelt thanks and love,\nMr. & Mrs. Mayuran"
  );
}

/** { label, url } for what is due on this row today, or null. */
function waDue_(r, stage) {
  var family = String(r[COL.Family - 1] || "").trim();
  if (!family || !digits_(r[COL.Phone - 1])) return null;
  var coming = r[COL.Coming - 1];
  var sent = r[COL.Sent - 1] === true;
  var ticked = function (h) { return r[COL[h] - 1] === true; };
  var text = null, label = "";
  if (stage === "thanks") {
    if (coming === "Yes" && !ticked("WA thank-you")) { text = thanksMessage_(r); label = "Thank-you"; }
  } else if (stage === "event" && coming === "Yes") {
    if (!ticked("WA event reminder")) { text = eventReminderMessage_(r); label = "Event reminder"; }
  } else if (stage === "reply" && sent && !coming) {
    if (!ticked("WA reply reminder")) { text = replyReminderMessage_(family, seatsOf_(r), r[COL.Phone - 1]); label = "Reply reminder"; }
  } else if (!stage || (!sent && !coming)) {
    text = inviteMessage_(family, seatsOf_(r), r[COL.Phone - 1]); label = "Invite";
  }
  if (!text) return null;
  return { label: label + " ↗", url: "https://wa.me/" + waNumber_(r[COL.Phone - 1]) + "?text=" + encodeURIComponent(text) };
}
function waRich_(due) {
  var b = SpreadsheetApp.newRichTextValue().setText(due ? due.label : "");
  return due ? b.setLinkUrl(due.url).build() : b.build();
}
function setInviteLink_(sh, row, r) {
  sh.getRange(row, COL.WhatsApp).setRichTextValue(waRich_(waDue_(r, waStage_())));
}
/** Menu item (also run by setup and every morning): rebuild every row's WhatsApp link. */
function refreshInviteLinks() {
  var sh = sheet_();
  var data = sh.getDataRange().getValues();
  if (data.length < 2) return;
  var stage = waStage_();
  var cells = data.slice(1).map(function (r) {
    return [waRich_(waDue_(r, stage))];
  });
  sh.getRange(2, COL.WhatsApp, cells.length, 1).setRichTextValues(cells);
}
/** Menu items: show a reminder's links before its date (to test or send early), or go back to by-date. */
function waShowInvite() { waForce_("invite"); }
function waShowReply() { waForce_("reply"); }
function waShowEvent() { waForce_("event"); }
function waShowThanks() { waForce_("thanks"); }
function waByDate() { waForce_(""); }
function waForce_(stage) {
  var props = PropertiesService.getScriptProperties();
  if (stage) props.setProperty("WA_STAGE", stage);
  else props.deleteProperty("WA_STAGE");
  refreshInviteLinks();
  var msg = stage ? "WhatsApp column now shows: " + stage + " (until you choose 'by date')." : "WhatsApp column follows the dates again.";
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, "WhatsApp", 8); } catch (e) { Logger.log(msg); }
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
  if (!(col >= COL.WhatsApp && lastCol <= COL.Status)) {
    // anything that changes what's due (number, seats, Sent, reply, table, a WA tick): refresh those rows' links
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

// ------------------------------------------------------------------ photos → Drive (private)
/**
 * A guest photo is accepted only if:
 *   • today (Sri Lanka) is between PHOTOS_FROM and PHOTOS_UNTIL (no uploads before the reception);
 *   • the phone number sent with it is on the guest list (the site fills it in from their RSVP / invite link);
 *   • the family hasn't reached PHOTO_LIMIT;
 *   • it is a real JPEG / PNG / WebP image (checked by its bytes) under 8 MB.
 * It is saved PRIVATELY in a subfolder per family (easy to find and delete a family's photos), and logged in
 * the "Photos" tab. Nobody but you can see the folder unless you share it yourself.
 */
function savePhoto_(b) {
  var today = colomboToday_();
  if (today < PHOTOS_FROM) return { ok: false, error: "not_open" };
  if (today > PHOTOS_UNTIL) return { ok: false, error: "closed" };
  var phone = normPhone_(b.phone);
  if (!phone) return { ok: false, error: "phone" };
  var g = findGuest_(sheet_(), phone);
  if (!g) {
    logUnmatched_(phone, clean_(b.name, 80), "Photo upload: number not on the guest list", "(photo)", clean_(b.lang, 5));
    return { ok: false, error: "not_found" };
  }
  var family = displayFamily_(g.r[COL.Family - 1]) || "Guest";
  var log = photoLog_();
  var count = log.getDataRange().getValues().filter(function (x) {
    return String(x[1]) === family;
  }).length;
  if (count >= PHOTO_LIMIT) return { ok: false, error: "limit", max: PHOTO_LIMIT };

  var m = String(b.data || "").match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
  if (!m) return { ok: false, error: "bad_image" };
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) return { ok: false, error: "too_big" };
  if (!isImage_(bytes)) return { ok: false, error: "bad_image" };

  var who = clean_(b.name, 60).replace(/^'/, "").replace(/[^\p{L}\p{N}\s.&-]/gu, "").trim();
  var stamp = Utilities.formatDate(new Date(), "Asia/Colombo", "yyyy-MM-dd HH.mm.ss");
  var safeFam = family.replace(/[^\p{L}\p{N}\s.&-]/gu, "").trim() || "Guest";
  var file = familyFolder_(safeFam).createFile(
    Utilities.newBlob(bytes, "image/" + m[1], stamp + " – " + safeFam + (who ? " – " + who : "") + "." + (m[1] === "jpeg" ? "jpg" : m[1])),
  );
  log.appendRow([new Date(), family, phone, who, file.getName(), file.getUrl()]);
  return { ok: true, count: count + 1, max: PHOTO_LIMIT };
}
/** Checks the file really starts like a JPEG, PNG or WebP (not just a renamed file). */
function isImage_(bytes) {
  var u = function (i) { return bytes[i] & 255; };
  if (bytes.length < 12) return false;
  if (u(0) === 0xff && u(1) === 0xd8 && u(2) === 0xff) return true; // JPEG
  if (u(0) === 0x89 && u(1) === 0x50 && u(2) === 0x4e && u(3) === 0x47) return true; // PNG
  return u(0) === 0x52 && u(1) === 0x49 && u(2) === 0x46 && u(3) === 0x46 && u(8) === 0x57 && u(9) === 0x45 && u(10) === 0x42 && u(11) === 0x50; // RIFF…WEBP
}
function familyFolder_(name) {
  var root = folder_();
  var it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}
/** The "Photos" tab: one row per photo (when, family, number, name typed, file, link). */
function photoLog_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var t = ss.getSheetByName("Photos");
  if (t) return t;
  t = ss.insertSheet("Photos");
  t.getRange(1, 1, 1, 6).setValues([["Time", "Family", "Phone", "Name typed", "File", "Link (private)"]]).setFontWeight("bold").setBackground("#fcecf1");
  t.getRange("C:C").setNumberFormat("@");
  t.setFrozenRows(1);
  return t;
}
function folder_() {
  var id = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
  if (!id) throw new Error("Run setup first");
  return DriveApp.getFolderById(id);
}
/** Turns off "anyone with the link" on a folder and everything inside it. Returns how many items were changed. */
function makePrivate_(folder) {
  var n = 0;
  var fix = function (item) {
    if (item.getSharingAccess() !== DriveApp.Access.PRIVATE) {
      item.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
      n++;
    }
  };
  fix(folder);
  var files = folder.getFiles();
  while (files.hasNext()) fix(files.next());
  var subs = folder.getFolders();
  while (subs.hasNext()) n += makePrivate_(subs.next());
  return n;
}
/** Menu item: run this NOW on a live site. Makes the photos folder and every photo in it private. */
function lockPhotos() {
  var n = makePrivate_(folder_());
  var msg = "The photos folder is now private (" + n + " item(s) changed). Only you can open it. " +
    "People you added by name in Drive's Share box still have access: check Share → General access and the people list.";
  Logger.log(msg);
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, "Photos", 15); } catch (e) { /* run from the editor */ }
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

// ------------------------------------------------------------------ reminder + thank-you emails (daily trigger)
/**
 * Runs every morning (~9 AM, trigger made by `setup`):
 *   • refreshes the WhatsApp column, so the reminder that is due shows up on its date;
 *   • event reminder email (once per family): from REMIND_FROM_DAYS before (Wed 17 Feb) until
 *     REMIND_UNTIL_DAYS before (Fri 19 Feb) for families who reply late. Date written in "Reminder email".
 *   • thank-you email (once per family): the day after (Sun 21 Feb), or up to 3 days later if a run was
 *     missed. Date written in "Thank-you email".
 * Only families marked Coming = Yes with a valid email. Reminder 1 (reply reminder) is WhatsApp only:
 * families who haven't replied haven't given an email. Sent from SENDER_EMAIL only.
 */
function sendReminders() {
  try { refreshInviteLinks(); } catch (e) { Logger.log("WhatsApp links not refreshed: " + e); }
  var days = daysUntilEvent_();
  var kind = days <= REMIND_FROM_DAYS && days >= REMIND_UNTIL_DAYS ? "event" : days <= -1 && days >= -3 ? "thanks" : "";
  if (!kind || !senderOk_()) return;
  var col = kind === "event" ? COL["Reminder email"] : COL["Thank-you email"];
  var sh = sheet_();
  var data = sh.getDataRange().getValues();
  var sent = 0;
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    var email = String(r[COL.Email - 1] || "").trim();
    if (r[COL.Coming - 1] !== "Yes" || !validEmail_(email) || r[col - 1]) continue;
    if (MailApp.getRemainingDailyQuota() < 1) break; // Gmail's daily limit: the rest go tomorrow
    try {
      sendMail_(email, kind === "event" ? reminder_(r, days) : thankYou_(r));
      sh.getRange(i + 1, col).setValue(new Date());
      sent++;
    } catch (e) {
      Logger.log((kind === "event" ? "Reminder" : "Thank-you") + " to " + email + " failed: " + e);
    }
  }
  Logger.log((kind === "event" ? "Event reminders" : "Thank-you emails") + " sent: " + sent);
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

function sendMail_(to, m) {
  MailApp.sendEmail({ to: to, subject: m.subject, body: m.text, htmlBody: m.html, name: SENDER_NAME, replyTo: SENDER_EMAIL });
}
function sendReminderMail_(to, r, days) {
  sendMail_(to, reminder_(r, days));
}

/** Whole days from today to the reception, counted on Sri Lanka dates (independent of the project time zone). */
function daysUntilEvent_() {
  var toUtc = function (k) {
    var p = k.split("-");
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  };
  var ev = Utilities.formatDate(new Date(EVENT.dateIso), "Asia/Colombo", "yyyy-MM-dd");
  return Math.round((toUtc(ev) - toUtc(colomboToday_())) / 86400000);
}

/**
 * Run by hand (or from the menu): who the script runs as, the daily triggers, Gmail's quota, which
 * WhatsApp reminder is on, and how many families each reminder still has to reach. Sends nothing.
 */
function checkReminders() {
  var me = "";
  try { me = Session.getEffectiveUser().getEmail(); } catch (e) { /* ignore */ }
  var log = [];
  log.push(me.toLowerCase() === SENDER_EMAIL.toLowerCase()
    ? "✓ Emails will be sent from " + SENDER_EMAIL + " (as " + SENDER_NAME + ")."
    : "✗ This script runs as " + (me || "an unknown account") + ", not " + SENDER_EMAIL + ": emails will NOT be sent.");
  var handlers = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  log.push(handlers.indexOf("sendReminders") >= 0 ? "✓ Daily reminder run is on (about 9 AM)." : "✗ No reminder trigger: run setup once.");
  log.push(handlers.indexOf("sendDigest") >= 0 ? "✓ Daily summary email to you is on (about " + DIGEST_HOUR + ":00)." : "✗ No summary trigger: run setup once.");
  log.push("Days until the reception: " + daysUntilEvent_() + ". Emails left today: " + MailApp.getRemainingDailyQuota() + ".");
  log.push("WhatsApp column shows: " + ({ "": "invites", reply: "1. reply reminders", event: "2. event reminders", thanks: "3. thank-you messages" }[waStage_()]) +
    (PropertiesService.getScriptProperties().getProperty("WA_STAGE") ? " (chosen from the menu)" : " (by date)") + ".");
  var data = sheet_().getDataRange().getValues().slice(1);
  var n = { r1: 0, r2wa: 0, r2mail: 0, r2done: 0, noEmail: 0, r3wa: 0, r3mail: 0, r3done: 0 };
  data.forEach(function (r) {
    if (!String(r[COL.Family - 1]).trim()) return;
    var c = r[COL.Coming - 1];
    if (!c && r[COL.Sent - 1] === true && r[COL["WA reply reminder"] - 1] !== true) n.r1++;
    if (c !== "Yes") return;
    if (r[COL["WA event reminder"] - 1] !== true) n.r2wa++;
    if (r[COL["WA thank-you"] - 1] !== true) n.r3wa++;
    if (!validEmail_(r[COL.Email - 1])) { n.noEmail++; return; }
    if (r[COL["Reminder email"] - 1]) n.r2done++; else n.r2mail++;
    if (r[COL["Thank-you email"] - 1]) n.r3done++; else n.r3mail++;
  });
  log.push("1. Reply reminder (WhatsApp, from " + WA_REPLY_FROM + "): " + n.r1 + " families still to remind.");
  log.push("2. Event reminder: WhatsApp " + n.r2wa + " still to send · email " + n.r2mail + " due (from " + REMIND_FROM_DAYS + " days before), " + n.r2done + " already sent.");
  log.push("3. Thank-you (from " + WA_THANKS_FROM + "): WhatsApp " + n.r3wa + " still to send · email " + n.r3mail + " due, " + n.r3done + " already sent.");
  log.push("Coming without an email (WhatsApp only): " + n.noEmail + ".");
  log.forEach(function (l) { Logger.log(l); });
  try { SpreadsheetApp.getUi().alert("Reminders", log.join("\n\n"), SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* run from the editor */ }
}

function fakeGuest_(people, veg, table) {
  var f = [];
  f[COL.Family - 1] = "Thanushan";
  f[COL.Phone - 1] = "0771234567";
  f[COL.People - 1] = people;
  f[COL.Veg - 1] = veg;
  f[COL["Non-veg"] - 1] = people - veg;
  f[COL.Table - 1] = table || "";
  return f;
}
/** Run by hand: sends ONE sample event reminder (a family of 3 at table 5) to SENDER_EMAIL. */
function testReminder() {
  if (!senderOk_()) return;
  sendMail_(SENDER_EMAIL, reminder_(fakeGuest_(3, 2, "5"), 3));
  Logger.log("Sample reminder sent to " + SENDER_EMAIL + ".");
}
/** Same, for one person, as sent the day before (to see the individual wording). */
function testReminderOnePerson() {
  if (!senderOk_()) return;
  sendMail_(SENDER_EMAIL, reminder_(fakeGuest_(1, 0), 1));
  Logger.log("Sample reminder (one person) sent to " + SENDER_EMAIL + ".");
}
/** Run by hand: sends ONE sample thank-you email to SENDER_EMAIL. */
function testThankYou() {
  if (!senderOk_()) return;
  sendMail_(SENDER_EMAIL, thankYou_(fakeGuest_(3, 2)));
  Logger.log("Sample thank-you sent to " + SENDER_EMAIL + ".");
}
/** Run by hand: logs all four WhatsApp messages for a sample family (nothing is sent). */
function previewWhatsApp() {
  var f = fakeGuest_(3, 2, "5");
  f[COL.Seats - 1] = 3;
  Logger.log("INVITE\n\n" + inviteMessage_("Thanushan", 3, f[COL.Phone - 1]));
  Logger.log("1. REPLY REMINDER\n\n" + replyReminderMessage_("Thanushan", 3, f[COL.Phone - 1]));
  Logger.log("2. EVENT REMINDER\n\n" + eventReminderMessage_(f));
  Logger.log("3. THANK-YOU\n\n" + thanksMessage_(f));
}

// ---- email design (shared by both emails)
var MAIL_ = { gold: "#a87a1f", wine: "#5a1d3a", ink: "#4a2233", soft: "#8b6878" };
function mailBtn_(href, label, solid) {
  return '<a href="' + esc_(href) + '" style="display:inline-block;margin:6px;padding:12px 22px;border-radius:999px;text-decoration:none;font-size:15px;' +
    (solid ? "background:#c2477c;color:#ffffff" : "border:1px solid #c2477c;color:#c2477c") + '">' + esc_(label) + "</a>";
}
function mailPage_(kicker, inner, footer) {
  var c = MAIL_;
  return '<div style="background:#f6efe6;padding:24px 12px">' +
    '<div style="font-family:Georgia,\'Times New Roman\',serif;color:' + c.ink + ';max-width:560px;margin:0 auto;background:#fffbf6;border:1px solid #e9d2a0;border-radius:18px;overflow:hidden">' +
    '<div style="height:6px;background:linear-gradient(90deg,#e8a33d,#c2477c,#e8a33d)"></div>' +
    '<div style="padding:28px 26px 8px;text-align:center">' +
    '<div style="font-size:12px;letter-spacing:4px;text-transform:uppercase;color:' + c.gold + '">' + esc_(kicker) + "</div>" +
    '<div style="font-size:30px;color:' + c.wine + ';margin:10px 0 2px">Rohit Reddy &amp; Gayathiri</div>' +
    '<div style="font-size:15px;font-style:italic;color:' + c.soft + '">Reception · ' + esc_(EVENT.dateText) + "</div>" +
    '<div style="color:' + c.gold + ';font-size:18px;margin:14px 0 0">❦</div></div>' +
    inner +
    '<div style="padding:12px 20px;border-top:1px solid #f0e2c4;text-align:center;font-size:12px;color:' + c.soft + '">' + esc_(footer) + "</div>" +
    "</div></div>";
}
function mailParas_(paras) {
  return '<div style="padding:8px 28px 4px;font-size:17px;line-height:1.6">' +
    paras.map(function (p) { return "<p>" + esc_(p) + "</p>"; }).join("") + "</div>";
}
function mailSign_(closing) {
  var c = MAIL_;
  return '<div style="padding:18px 28px 26px;font-size:16px;line-height:1.6">' + esc_(closing) + ',<br><b style="color:' + c.wine + '">' + esc_(SENDER_NAME) + "</b><br>" +
    '<span style="font-size:14px;color:' + c.soft + '">' + esc_(EVENT.hosts) + "</span></div>";
}

/** Reminder 2 email: { subject, html, text } for one guest row. */
function reminder_(r, days) {
  var people = parseInt(r[COL.People - 1], 10) || 1;
  var veg = parseInt(r[COL.Veg - 1], 10) || 0;
  var nonveg = r[COL["Non-veg"] - 1] === "" || r[COL["Non-veg"] - 1] == null ? people - veg : parseInt(r[COL["Non-veg"] - 1], 10) || 0;
  var many = people > 1;
  var who = greeting_(r[COL.Family - 1], people, r[COL["Replied as"] - 1]);
  var soon = days >= 2 && days <= 6;
  var when = days === 1 ? "tomorrow" : soon ? "this Saturday" : "on " + EVENT.dateText;
  var kicker = days === 1 ? "See you tomorrow" : soon ? "See you this Saturday" : "See you soon";
  var food = many
    ? [veg ? veg + " vegetarian" : "", nonveg ? nonveg + " non-vegetarian" : ""].filter(String).join(", ")
    : veg ? "vegetarian" : "non-vegetarian";
  var guests = people + (many ? " guests" : " guest") + " · " + food;
  var table = String(r[COL.Table - 1] || "").trim().replace(/^table\s*/i, "");
  var tableLine = table
    ? "Your table: " + table + " (you can also scan the QR code at the entrance)"
    : "Your table: please scan the QR code at the entrance to find it";
  var link = personalLink_(r[COL.Phone - 1], "rsvp");
  var subject = (days === 1 ? "See you tomorrow!" : soon ? "See you this Saturday!" : "See you soon!") + " Reception of Rohit Reddy & Gayathiri";

  var p1 = "With immense joy and pleasure, we, Mr. & Mrs. Mayuran, look forward to welcoming " + (many ? "you and your family" : "you") +
    " " + when + " as we celebrate the reception of our beloved daughter, Gayathiri and Rohit Reddy.";
  var p2 = "Your gracious presence and blessings will make the celebration even more memorable. Here is everything you need for the evening:";
  var p3 = "If your plans have changed and you are no longer able to come, kindly mark \"Not coming\" on your invitation (or change the number of guests), so that we can adjust the arrangements. You are also welcome to call us:";

  var text =
    "Dear " + who + ",\n\n" + p1 + "\n\n" + p2 + "\n\n" +
    "Date: " + EVENT.dateText + "\n" +
    "Time: " + EVENT.timeText + ", followed by dinner\n" +
    "Venue: " + EVENT.place + ", " + EVENT.address + "\n" +
    "Your reply: " + guests + "\n" +
    tableLine + "\n\n" +
    "Directions: " + EVENT.mapsUrl + "\n" +
    "Update your reply: " + link + "\n\n" +
    p3 + "\n" + EVENT.contacts.map(function (c) { return c[0] + " – " + c[1]; }).join("\n") + "\n\n" +
    NO_GIFTS + "\n\n" +
    "With warm regards and love,\n" + SENDER_NAME + "\n" + EVENT.hosts;

  var c = MAIL_;
  var row = function (icon, label, value) {
    return '<tr><td style="padding:8px 10px 8px 0;vertical-align:top;font-size:20px;width:30px">' + icon + "</td>" +
      '<td style="padding:8px 0;vertical-align:top"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:' + c.gold + '">' + label + "</div>" +
      '<div style="font-size:17px;line-height:1.45;color:' + c.ink + '">' + value + "</div></td></tr>";
  };
  var html = mailPage_(kicker,
    mailParas_(["Dear " + who + ",", p1, p2]) +
    '<div style="margin:6px 22px 14px;padding:10px 18px;background:#ffffff;border:1px solid #f0e2c4;border-radius:14px">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">' +
    row("📅", "Date", esc_(EVENT.dateText)) +
    row("🕕", "Time", esc_(EVENT.timeText) + ", followed by dinner") +
    row("📍", "Venue", esc_(EVENT.place) + "<br>" + esc_(EVENT.address)) +
    row("👥", "Your reply", esc_(guests)) +
    row("🪑", "Your table", table ? "<b>" + esc_(table) + "</b><br><span style=\"font-size:14px;color:" + c.soft + "\">You can also scan the QR code at the entrance.</span>" : "Please scan the QR code at the entrance to find your table.") +
    "</table></div>" +
    '<div style="text-align:center;padding:2px 16px 10px">' + mailBtn_(EVENT.mapsUrl, "Get directions", true) + mailBtn_(link, "Update my reply", false) + "</div>" +
    '<div style="padding:4px 28px 0;font-size:15px;line-height:1.6;color:' + c.ink + '"><p>' + esc_(p3) + "</p>" +
    '<p style="margin-top:-6px">' + EVENT.contacts.map(function (x) {
      return esc_(x[0]) + ' – <a href="tel:' + x[1].replace(/\s/g, "") + '" style="color:#c2477c;text-decoration:none">' + esc_(x[1]) + "</a>";
    }).join("<br>") + "</p></div>" +
    '<div style="margin:10px 22px 0;padding:12px 16px;background:#fff3e3;border-radius:12px;text-align:center;font-style:italic;color:' + c.wine + ';font-size:15px">🙏 ' + esc_(NO_GIFTS) + "</div>" +
    mailSign_("With warm regards and love"),
    "You are receiving this because you replied to our invitation with this email address.");
  return { subject: subject, html: html, text: text };
}

/** Reminder 3 email: thank-you + photo upload. Goes to everyone who said they were coming. */
function thankYou_(r) {
  var people = parseInt(r[COL.People - 1], 10) || 1;
  var who = greeting_(r[COL.Family - 1], people, r[COL["Replied as"] - 1]);
  var photos = EVENT.siteUrl + "/#photos";
  var p1 = "Thank you so much for being part of the reception of our beloved daughter, Gayathiri and Rohit Reddy. Your love and blessings made the evening truly special for our family.";
  var p2 = "If you took any photos at the reception, we would love to see them. You can share them with us on the invitation; they come privately to our family and are not shown to other guests.";
  var text = "Dear " + who + ",\n\n" + p1 + "\n\n" + p2 + "\n\nUpload photos: " + photos + "\n\n" +
    "With heartfelt thanks and love,\n" + SENDER_NAME + "\n" + EVENT.hosts;
  var html = mailPage_("Thank you",
    mailParas_(["Dear " + who + ",", p1, p2]) +
    '<div style="text-align:center;padding:4px 16px 6px">' + mailBtn_(photos, "Upload photos", true) + "</div>" +
    mailSign_("With heartfelt thanks and love"),
    "You are receiving this because you replied to our invitation with this email address.");
  return { subject: "Thank you for celebrating with us! Rohit Reddy & Gayathiri", html: html, text: text };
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
