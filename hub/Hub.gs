/*
  KR Swim Hub: the team's private back office. It lives in the "KR Swim Hub" Google Sheet
  (Extensions → Apps Script). These .gs files run on Google's computers, not in your browser.

  The code is split by area, so you know where to look:
    Hub.gs     this file: the KR Hub menu, opening the web page, setting up tabs, small helpers
    Roster.gs  the Roster tab: one row per swimmer (contact form, required forms, fees, gear…)
    Mail.gs    team emails: who gets them, sending, the Log, Sent emails and Draft tabs
    Meets.gs   the season's availability and sign-out forms (updated every night) and a tab per meet
    Index.html the web page you open (right now the email editor)

  How the files fit together: Apps Script treats every .gs file in the project as one big
  file. A function written in Roster.gs can be used in Mail.gs with no import. The split is
  only so things are easy to find. Two files must never define the same name, though; if two
  functions share a name, one silently replaces the other.

  Naming rule: functions ending in _ (like readRoster_) are private. Apps Script hides them
  from the web page and from the Run menu. Everything else can be called by Index.html with
  google.script.run, so only leave the _ off functions the page actually needs.
*/


/***** OPENING THE HUB *****/

// Runs when someone opens the hub's web address. Sends back the page.
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('KR Swim Hub')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Adds the "KR Hub" menu to the Sheet each time it opens.
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('KR Hub')
    .addItem('Open KR Swim Hub', 'showHubLink')
    .addSeparator()
    .addSubMenu(ui.createMenu('Meets')       // Meets.gs
      .addItem('Make next meet\'s tab now', 'makeNextMeetTabNow')
      .addItem('Update forms now', 'updateFormsNow')
      .addItem('Show website links', 'showFormsJson')
      .addSeparator()
      .addItem('Set up season (once a year)', 'setupSeason'))
    .addSeparator()
    .addItem('Set up tabs', 'setupSheets')
    .addToUi();
}

function showHubLink() {
  const url = ScriptApp.getService().getUrl();
  const html = url
    ? `<p style="font:14px sans-serif"><a href="${url}" target="_blank">Open KR Swim Hub ↗</a></p>`
    : '<p style="font:14px sans-serif">Not deployed yet. In Apps Script: Deploy → New deployment → Web app.</p>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(260).setHeight(80), 'KR Swim Hub');
}

// Makes every tab the hub uses. Safe to run again: it never deletes or moves anything you typed.
function setupSheets() {
  setupRoster_(); // Roster.gs
  setupMail_();   // Mail.gs
}


/***** SMALL HELPERS (used by more than one area) *****/

// The header row of a tab, as a list of trimmed names.
function headerRow_(sh) {
  return sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(h => String(h).trim());
}

// Adds rows/columns if the tab is smaller than we need (a new tab has 26 columns).
function ensureSize_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}

// Splits "a@x.com, b@y.com" or "girls; state team" into a clean list.
function splitList_(value) {
  return String(value || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
}

function isEmail_(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

// True for a ticked checkbox, or a cell that says Yes / Y / True.
function isChecked_(v) {
  if (v === true) return true;
  const s = String(v || '').trim().toLowerCase();
  return s === 'yes' || s === 'y' || s === 'true';
}
