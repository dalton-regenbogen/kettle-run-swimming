/*
  KR Swim Hub: the team's private back office. It lives in the "KR Swim Hub" Google Sheet
  (Extensions → Apps Script). These .gs files run on Google's computers, not in your browser.

  The code is split by area, so you know where to look:
    Hub.gs     this file: the KR Hub menu, opening the web page, setting up tabs, small helpers
    Roster.gs  the Roster tab: one row per swimmer (contact form, required forms, fees, gear…)
    Mail.gs    team emails: who gets them, sending, the Log, Sent emails and Draft tabs
    Meets.gs   the season's availability and sign-out forms (updated every night) and a tab per meet
    RollCall.gs  the bus roll call for away meets (its page is RollCall.html)
    Index.html the web page you open: the email editor

  How the files fit together: Apps Script treats every .gs file in the project as one big
  file. A function written in Roster.gs can be used in Mail.gs with no import. The split is
  only so things are easy to find. Two files must never define the same name, though; if two
  functions share a name, one silently replaces the other.

  Naming rule: functions ending in _ (like readRoster_) are private. Apps Script hides them
  from the web page and from the Run menu. Everything else can be called by Index.html with
  google.script.run, so only leave the _ off functions the page actually needs.
*/


/***** OPENING THE HUB *****/

// Runs when someone opens the hub's web address. Sends back the page: the email editor
// (Index.html), or roll call (RollCall.html) when the address ends in ?page=roll.
// (e.parameter holds whatever comes after the "?" in the address.)
function doGet(e) {
  const roll = e && e.parameter && e.parameter.page === 'roll';
  return HtmlService.createHtmlOutputFromFile(roll ? 'RollCall' : 'Index')
    .setTitle(roll ? 'Roll call' : 'KR Swim Hub')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Adds the "KR Hub" menu to the Sheet each time it opens.
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('KR Hub')
    .addItem('Open KR Swim Hub', 'showHubLink')
    .addSeparator()
    .addSubMenu(ui.createMenu('Meets')       // Meets.gs
      .addItem('Make or update next meet\'s tab', 'makeOrUpdateNextMeetTab')
      .addItem('Update forms now', 'updateFormsNow')
      .addItem('Show website links', 'showFormsJson')
      .addSeparator()
      .addItem('Set up season (once a year)', 'setupSeason'))
    .addSeparator()
    .addItem('Tidy tabs', 'tidyTabs')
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


/***** TIDY TABS *****/

// The tabs you work in, in this order, then each meet's tab (in meet order).
const FIRST_TABS = ['Roster', 'Sent emails', 'Log', 'Jackets'];

/*
  KR Hub → Tidy tabs. Puts the Sheet back in order:
    - deletes answer tabs from forms the hub no longer uses (the old season-wide forms, test
      forms…), and moves those forms to the Drive trash (kept 30 days)
    - hides the working tabs you don't need to open: Draft (Mail's saved draft), Meet template,
      and each meet form's answers tab (the meet tab shows those answers)
    - orders the rest: Roster, Sent emails, Log, Jackets, then the meet tabs
  Any other tab it doesn't know is listed first, and you choose whether to delete those too.
*/
function tidyTabs() {
  const ss = SpreadsheetApp.getActive();
  const ui = SpreadsheetApp.getUi();
  const hubForms = Object.values(getMeetForms_()).flatMap(forms => Object.values(forms).map(saved => saved.id));
  const tabs = ss.getSheets().map(sh => ({ sh, name: sh.getName(), formUrl: sh.getFormUrl() || '' }));
  const isHubAnswers = t => hubForms.some(id => t.formUrl.includes(id));

  const meetNames = fetchSeason_().meets.map(m => m.name);
  const hiddenNames = [DRAFT_SHEET, MEET_TEMPLATE_SHEET];
  const known = new Set([...FIRST_TABS, ...meetNames, ...hiddenNames]);
  const oldAnswers = tabs.filter(t => t.formUrl && !isHubAnswers(t));
  const others = tabs.filter(t => !t.formUrl && !known.has(t.name));

  const list = items => items.map(t => `   ${t.name}`).join('\n');
  const answer = ui.alert('Tidy tabs',
    (oldAnswers.length ? `Delete these old form answer tabs (their forms go to the Drive trash):\n${list(oldAnswers)}\n\n` : '') +
    'Hide Draft, Meet template and each meet form\'s answers tab, and put the rest in order: ' +
    `${FIRST_TABS.join(', ')}, then the meet tabs.\n\n` +
    (others.length
      ? `These other tabs aren't part of the hub:\n${list(others)}\n\nYes: delete them too.   No: keep them (they go after the meet tabs).   Cancel: change nothing.`
      : 'OK to go ahead?'),
    others.length ? ui.ButtonSet.YES_NO_CANCEL : ui.ButtonSet.OK_CANCEL);
  if (answer === ui.Button.CANCEL || answer === ui.Button.CLOSE) return;
  const deleteOthers = answer === ui.Button.YES;

  const problems = [];
  oldAnswers.forEach(t => {
    try {
      const form = FormApp.openByUrl(t.formUrl);
      form.removeDestination();
      DriveApp.getFileById(form.getId()).setTrashed(true);
    } catch (e) {} // the form is already gone: just the tab to delete
    try { ss.deleteSheet(t.sh); } catch (e) { problems.push(`${t.name}: ${e.message}`); }
  });
  if (deleteOthers) others.forEach(t => {
    try { ss.deleteSheet(t.sh); } catch (e) { problems.push(`${t.name}: ${e.message}`); }
  });

  // Hide the working tabs.
  ss.getSheets().forEach(sh => {
    if (hiddenNames.includes(sh.getName()) || isHubAnswers({ formUrl: sh.getFormUrl() || '' })) sh.hideSheet();
  });

  // Order the visible tabs; hidden ones end up after them.
  const order = [...FIRST_TABS, ...meetNames, ...(deleteOthers ? [] : others.map(t => t.name))];
  let position = 1;
  order.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.isSheetHidden()) return;
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(position++);
  });
  if (ss.getSheetByName('Roster')) ss.setActiveSheet(ss.getSheetByName('Roster'));
  if (problems.length) ui.alert('Some tabs couldn\'t be deleted', problems.join('\n'), ui.ButtonSet.OK);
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
