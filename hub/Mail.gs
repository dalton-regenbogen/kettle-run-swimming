/*
  Team emails. Works out who gets each email (from the Roster tab), sends through the Gmail
  API, and keeps the Log, Sent emails and Draft tabs. Index.html is the editor page that
  calls these functions. See Hub.gs for how the files fit together.
*/

/***** SETTINGS *****/
const LOG_SHEET   = 'Log';
const DRAFT_SHEET = 'Draft';
const SENT_SHEET  = 'Sent emails';

// The name families see next to headcoach@kettlerunswim.org in their inbox.
const FROM_NAME = 'Kettle Run Swimming';

// Pause between families so Gmail doesn't think we're a spam bot (milliseconds).
const PAUSE_MS = 400;

const LOG_HEADERS = ['Timestamp', 'Type', 'Subject', 'Groups', 'Audience', 'Family', 'To', 'Status', 'Error'];
const SENT_HEADERS = ['Sent', 'Subject', 'Groups', 'Audience', 'Families', 'Content'];
const PAST_EMAILS_SHOWN = 25; // how many recent emails the editor's "Past emails" list offers


/***** SETTING UP THE TABS *****/

// Called by Set up tabs (Hub.gs).
function setupMail_() {
  const ss = SpreadsheetApp.getActive();
  let log = ss.getSheetByName(LOG_SHEET);
  if (!log) log = ss.insertSheet(LOG_SHEET);
  log.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]).setFontWeight('bold');
  log.setFrozenRows(1);

  if (!ss.getSheetByName(DRAFT_SHEET)) ss.insertSheet(DRAFT_SHEET).hideSheet();
  sentSheet_();
}


/***** ROSTER → FAMILIES *****/

/*
  Works out who gets the email.
    groups:   list of group names to include ([] = everyone)
    audience: 'family' (parents in To, swimmers in Cc) or 'parents' (parents only)

  Swimmers who share a parent email are siblings, so they're merged into ONE email.
  A row with no swimmer name is an individual contact (coach, AD...): their address goes
  in Best Email and they get their own copy.

  Returns { families: [{ label, to, cc }], skipped: [{ row, name, reason }] }.
*/
function buildFamilies_(groups, audience) {
  const wanted = groups.map(g => g.toLowerCase());
  const skipped = [];

  const rows = readRoster_().filter(c => {
    if (!c.active) return false;
    if (wanted.length && !c.groups.some(g => wanted.includes(g.toLowerCase()))) return false;

    const bad = [c.swimmerEmail, ...c.parents].filter(e => e && !isEmail_(e));
    if (bad.length) {
      skipped.push({ row: c.row, name: c.swimmer || c.parents.join(', '), reason: `Doesn't look like an email: ${bad.join(', ')}` });
      return false;
    }
    if (!c.parents.length) {
      // Never email a swimmer without a parent on it.
      skipped.push({ row: c.row, name: c.swimmer, reason: 'No parent email' });
      return false;
    }
    return true;
  });

  // Group rows that share any parent email (siblings) into one family.
  const families = [];
  const familyOf = {}; // parent email → family
  rows.forEach(c => {
    let fam = c.parents.map(e => familyOf[e]).find(Boolean);
    if (!fam) {
      fam = { swimmers: [], lastNames: [], parents: [], swimmerEmails: [] };
      families.push(fam);
    }
    if (c.swimmer) fam.swimmers.push(c.swimmer.split(' ')[0]);
    if (c.lastName) fam.lastNames.push(c.lastName);
    if (c.swimmerEmail) fam.swimmerEmails.push(c.swimmerEmail);
    c.parents.forEach(e => {
      if (!fam.parents.includes(e)) fam.parents.push(e);
      familyOf[e] = fam;
    });
  });

  return {
    families: families.map(f => {
      // A swimmer whose address is also listed as a parent stays in To only.
      const cc = audience === 'parents' ? [] : f.swimmerEmails.filter(e => !f.parents.includes(e));
      const label = f.swimmers.length
        ? `${[...new Set(f.lastNames)].join(' / ')} (${f.swimmers.join(', ')})`
        : f.parents.join(', ');
      return { label, to: f.parents, cc: [...new Set(cc)] };
    }),
    skipped
  };
}

// For the editor page: every group name used in the Roster tab, for the checkboxes.
function getGroups() {
  const seen = {};
  readRoster_().forEach(c => c.groups.forEach(g => {
    if (!seen[g.toLowerCase()]) seen[g.toLowerCase()] = g;
  }));
  return Object.values(seen).sort((a, b) => a.localeCompare(b));
}

// For the editor page: who would get this email right now.
function getAudience(groups, audience) {
  const { families, skipped } = buildFamilies_(groups, audience);
  return {
    familyCount: families.length,
    addressCount: families.reduce((n, f) => n + f.to.length + f.cc.length, 0),
    families: families.map(f => f.label),
    skipped
  };
}

function getMyEmail() {
  return Session.getEffectiveUser().getEmail();
}

// The signature's phone number. It's stored with the script on Google (Project Settings →
// Script Properties → PHONE) because this code is saved in a public repo.
function getPhone() {
  return PropertiesService.getScriptProperties().getProperty('PHONE') || '';
}


/***** SENDING *****/

/*
  An email is plain text: header lines (To, Subject...), a blank line, then the body.
  Ours has two versions of the body, plain text and HTML, so every email app can show one.
  Non-English characters (curly quotes, emoji, the – dash) are base64-encoded so they arrive intact.
*/
function encodeHeader_(text) {
  return /^[\x20-\x7E]*$/.test(text)
    ? text
    : `=?UTF-8?B?${Utilities.base64Encode(text, Utilities.Charset.UTF_8)}?=`;
}

function base64Lines_(text) {
  return Utilities.base64Encode(text, Utilities.Charset.UTF_8).replace(/.{76}/g, '$&\r\n');
}

function buildMessage_(to, cc, subject, html, text) {
  const from = Session.getEffectiveUser().getEmail();
  const boundary = 'kr' + Utilities.getUuid().replace(/-/g, '');
  return [
    `From: ${encodeHeader_(FROM_NAME)} <${from}>`,
    `To: ${to.join(', ')}`,
    ...(cc.length ? [`Cc: ${cc.join(', ')}`] : []),
    `Subject: ${encodeHeader_(subject)}`,
    // Gives families an "Unsubscribe" link in Gmail; it just emails you, and spam filters like it.
    `List-Unsubscribe: <mailto:${from}?subject=Unsubscribe>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines_(text),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines_(html),
    `--${boundary}--`
  ].join('\r\n');
}

// Sends through the Gmail API (the "Gmail" service you added), which doesn't use the
// 100-a-day Apps Script email limit.
function sendRaw_(to, cc, subject, html, text) {
  const raw = Utilities.base64EncodeWebSafe(buildMessage_(to, cc, subject, html, text));
  Gmail.Users.Messages.send({ raw }, 'me');
}

function log_(type, subject, groups, audience, family, to, status, error) {
  SpreadsheetApp.getActive().getSheetByName(LOG_SHEET).appendRow([
    new Date(), type, subject, groups.join(', ') || 'Everyone', audience, family, to.join(', '), status, error || ''
  ]);
}

// email = { subject, html, text } built by the editor page.
function sendTest(email, testTo) {
  const to = splitList_(testTo);
  if (!to.length || !to.every(isEmail_)) throw new Error('Enter a valid test address.');
  sendRaw_(to, [], `[TEST] ${email.subject}`, email.html, email.text);
  log_('Test', email.subject, [], '-', '-', to, 'Sent');
  return to.join(', ');
}

function sendToFamilies(email, groups, audience) {
  if (!email.subject.trim()) throw new Error('Add a subject first.');

  // Work out the families again here rather than trusting the page, in case the Sheet changed.
  const { families } = buildFamilies_(groups, audience);
  const audienceLabel = audience === 'parents' ? 'Parents only' : 'Swimmers + parents';
  let sent = 0;
  const failed = [];

  families.forEach(f => {
    const logged = f.cc.length ? [...f.to, `cc: ${f.cc.join(', ')}`] : f.to; // for the Log's To column
    try {
      sendRaw_(f.to, f.cc, email.subject, email.html, email.text);
      log_('Send', email.subject, groups, audienceLabel, f.label, logged, 'Sent');
      sent++;
    } catch (e) {
      log_('Send', email.subject, groups, audienceLabel, f.label, logged, 'Failed', e.message);
      failed.push(`${f.label}: ${e.message}`);
    }
    Utilities.sleep(PAUSE_MS);
  });

  // One row in the Sent emails tab. If that fails, the emails still went out, so just report it.
  let archived = false;
  if (sent) {
    try {
      archive_(email.subject, groups, audienceLabel, sent, email.content || '');
      archived = true;
    } catch (e) {}
  }

  return { sent, failed, archived };
}


/***** SENT EMAILS (one row per email you send, so you can reuse it later) *****/

// Makes the tab the first time it's needed, so there's no setup step.
function sentSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SENT_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SENT_SHEET);
    sh.getRange(1, 1, 1, SENT_HEADERS.length).setValues([SENT_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

// content is the email's text and blocks as JSON (not the HTML), so it can be opened and
// edited again, and it picks up any design changes made since.
function archive_(subject, groups, audienceLabel, familyCount, content) {
  // A cell holds at most 50,000 characters, and a cut-off copy couldn't be reopened.
  if (content.length > 50000) content = '';
  sentSheet_().appendRow([new Date(), subject, groups.join(', ') || 'Everyone', audienceLabel, familyCount, content]);
}

// For the editor's "Past emails" list, newest first. Dates are sent as text because
// google.script.run can't pass Date objects to the page.
function getPastEmails() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SENT_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  const n = Math.min(PAST_EMAILS_SHOWN, sh.getLastRow() - 1);
  const rows = sh.getRange(sh.getLastRow() - n + 1, 1, n, SENT_HEADERS.length).getValues();
  const tz = Session.getScriptTimeZone();
  return rows.reverse().filter(r => r[5]).map(r => ({
    date: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'MMM d') : String(r[0]),
    subject: String(r[1]),
    content: String(r[5])
  }));
}


/***** DRAFT (so you can close the page and come back, even on another device) *****/

function saveDraft(json) {
  SpreadsheetApp.getActive().getSheetByName(DRAFT_SHEET).getRange('A1').setValue(json);
}

function loadDraft() {
  const sh = SpreadsheetApp.getActive().getSheetByName(DRAFT_SHEET);
  return sh ? String(sh.getRange('A1').getValue() || '') : '';
}
