/*
  Meets: a Google Form per meet (made and kept up to date by the hub), and a tab per meet for
  entries (see "A TAB PER MEET" below).

    "Meet #1 Availability (Fri, Dec 4)"   every meet          Swimmer, Can you swim?, notes; Yes → 1st and 2nd event choice
    "Meet #1 Sign-out (Fri, Dec 4)"       meets not at WARF   Swimmer(s), who consents, released to, acknowledgement

  Each form is about one meet only, so nobody can answer for the wrong meet. The forms live in
  one Drive folder ("KR Swim Hub forms 2026-2027"), and each saves its answers into its own
  hidden tab in this Sheet ("Meet #1 Availability answers"). The meet tab reads them for you.

  Every night the hub:
    - makes forms for any meet that doesn't have them yet (a meet added mid-season), and emails
      you, because the website needs the new links (Meets → Show website links)
    - refreshes every open form's swimmer list: Active Roster swimmers, not staff, as "Last, First"
    - opens and closes forms by date. Availability: one meet at a time, from the day after the
      previous meet's availability closed through two days before its own meet (or the meet's
      "availabilityCloses" in the meet file). Sign-out: until the end of meet day. Canceled
      meets close at once.
    - makes the tab for any meet whose availability just closed, and updates the tabs of
      meets still to come with new answers

  Where the meets come from: the website's meet file (kettlerunswim.org/assets/meets/…). The
  website's build (scripts/data.mjs) works out each meet's name ("Meet #3"), deadline and
  whether it needs sign-outs; the hub reads those, so the website and the forms always agree.

  New Apps Script ideas used here:
    FormApp       makes and edits Google Forms from code (the same as clicking in the Forms editor)
    DriveApp      makes the forms folder and moves each form into it
    UrlFetchApp   downloads a web address (the website's meet file)
    a "trigger"   tells Google to run a function on a schedule: here nightlyMeets(), around
                  12–1 AM every night. If a nightly run fails, Google emails you the error.
*/

/***** SETTINGS *****/
const SITE = 'https://kettlerunswim.org';
const TIME_ZONE = 'America/New_York'; // "today" for deadlines, whatever the project's setting says

// The choices for "1st choice" and "2nd choice" (same names as the entries tab), plus a way to
// say "put me anywhere". Both picks are required once a swimmer answers Yes.
const INDIVIDUAL_EVENTS = ['200 Free', '200 IM', '50 Free', '100 Fly', '100 Free', '500 Free', '100 Back', '100 Breast'];
const NO_PREFERENCE = "I don't care";
const EVENT_CHOICES = [...INDIVIDUAL_EVENTS, NO_PREFERENCE];
const REQUESTS_PAGE_TITLE = 'Event requests';
const REQUESTS_PAGE_HELP = `Pick two events you'd like to swim, or "${NO_PREFERENCE}". Coach makes the final lineup, but tries to give everyone their requests.`;

// Question titles. The answer tabs use these as column headers and the hub finds answers by
// them, so reword one only before Set up season (forms already made keep their old wording).
const Q = {
  swimmer: 'Swimmer',
  canSwim: 'Can you swim at this meet?',
  notes: 'Anything Coach should know?',
  first: '1st choice event',
  second: '2nd choice event',
  swimmers: 'Swimmer(s)',
  consent: 'Parent/guardian giving consent (first & last name)',
  releasedTo: 'Released to (first & last name)',
  acknowledge: 'I acknowledge that I understand and consent to my athlete being released from the KRHS Swim Team into the care of the person named above.'
};

// Kept in Script Properties (on Google, not in this public code):
const FORMS_PROPERTY = 'MEET_FORMS_BY_DATE'; // { "2026-12-04": { availability: { id, swimmerItem }, signOut: {…} } }
const FOLDER_PROPERTY = 'MEET_FORMS_FOLDER';  // the Drive folder's ID
const NEXT_OPEN_PROPERTY = 'NEXT_OPEN_MEET';  // the soonest meet still taking availability
const OLD_FORMS_PROPERTY = 'MEET_FORMS';      // the first version's two season-wide forms (retired)

// How the Availability forms get the email of whoever fills them in:
//   'verified'  Forms records the Google account they're signed in with, automatically (no box
//               to type in, can't be faked). Everyone must be signed in to a Google account.
//   'typed'     a required Email box they type into (no sign-in needed, but anything can be typed)
// Change it here, paste, and run Meets → Update forms now: every open form switches.
// (The parent Sign-out forms always use a typed box, since not every parent has a Google account.)
const AVAILABILITY_EMAIL = 'typed';

// The column Forms adds for the email (both kinds of form).
const EMAIL_COLUMN = 'Email Address';

// Sets an Availability form's email collection to match AVAILABILITY_EMAIL (only if different).
function setAvailabilityEmail_(form) {
  const types = FormApp.EmailCollectionType;
  if (types && typeof form.setEmailCollectionType === 'function') {
    const want = AVAILABILITY_EMAIL === 'verified' ? types.VERIFIED : types.RESPONDER_INPUT;
    if (form.getEmailCollectionType() !== want) form.setEmailCollectionType(want);
  } else if (!form.collectsEmail()) {
    form.setCollectEmail(true); // older Apps Script without the setting: a typed box
  }
}

const KINDS = {
  availability: { label: 'Availability', tab: 'Availability answers' },
  signOut: { label: 'Sign-out', tab: 'Sign-out answers' }
};


/***** SET UP SEASON (once a year) *****/

/*
  Makes a forms folder and every meet's forms, then turns on the nightly update. Last season's
  forms are left alone (closed), and their answer tabs are renamed with "(old)" so nothing is lost.
  At the end it shows the text for the website's src/assets/data/forms.json.
  It can take a few minutes. If Google stops it partway ("exceeded maximum execution time"),
  run it again: it picks up where it left off.
*/
function setupSeason() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const { season } = fetchSeason_();

  if (props.getProperty(FOLDER_PROPERTY)) {
    const folder = DriveApp.getFolderById(props.getProperty(FOLDER_PROPERTY));
    if (folder.getName() !== formsFolderName_(season)) {
      const answer = ui.alert(`Start the ${season} season?`,
        `This makes a new folder of forms for ${season}. Last season's forms are closed and kept.`, ui.ButtonSet.OK_CANCEL);
      if (answer !== ui.Button.OK) return;
      closeAllForms_();
      props.deleteProperty(FORMS_PROPERTY);
      props.deleteProperty(FOLDER_PROPERTY);
    }
  }
  retireSeasonWideForms_();
  if (!props.getProperty(FOLDER_PROPERTY)) props.setProperty(FOLDER_PROPERTY, DriveApp.createFolder(formsFolderName_(season)).getId());

  setupRoster_(); // makes sure the Roster has its Team column
  SpreadsheetApp.getActive().toast('Making every meet\'s forms. This takes a few minutes; a box with the website links appears when it\'s done.', 'KR Swim Hub', 300);
  ensureMeetForms_();
  syncForms_();
  installNightly_();
  showFormsJson();
}

const formsFolderName_ = season => `KR Swim Hub forms ${season}`;

// The first version had one availability form and one sign-out form for the whole season, with
// the meet as a question. Those are closed (with a pointer to the new links), and their answer
// tabs renamed "(old)", the first time the per-meet forms are set up.
function retireSeasonWideForms_() {
  const props = PropertiesService.getScriptProperties();
  const old = props.getProperty(OLD_FORMS_PROPERTY);
  if (!old) return;
  const ss = SpreadsheetApp.getActive();
  Object.values(JSON.parse(old)).forEach(saved => {
    try {
      FormApp.openById(saved.id).setAcceptingResponses(false);
      const tab = answersTabFor_(saved.id);
      if (tab) tab.setName(`${tab.getName()} (old)`);
    } catch (e) {} // already deleted: nothing to close
  });
  props.deleteProperty(OLD_FORMS_PROPERTY);
}

// Makes any missing forms for meets still to come. Saves after each one, so a run that's cut
// short loses nothing. Returns the names of the forms it made.
function ensureMeetForms_() {
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty(FOLDER_PROPERTY);
  if (!folderId) throw new Error('No forms folder yet. Use KR Hub → Meets → Set up season first.');
  const folder = DriveApp.getFolderById(folderId);
  cleanUpUnfinishedForms_(folder);
  const today = todayISO_();
  const made = [];

  // Saves one finished form right away.
  const save = (meet, kind, saved) => {
    const all = getMeetForms_();
    all[meet.date] = { ...(all[meet.date] || {}), [kind]: saved };
    props.setProperty(FORMS_PROPERTY, JSON.stringify(all));
    made.push(formTitle_(meet, kind));
  };

  fetchSeason_().meets.filter(m => !m.status && today <= m.date).forEach(meet => {
    const forms = getMeetForms_()[meet.date] || {};
    if (!forms.availability && today <= meet.availabilityCloses) save(meet, 'availability', makeAvailabilityForm_(meet, folder));
    if (!forms.signOut && meet.signOut) save(meet, 'signOut', makeSignOutForm_(meet, folder));
  });
  return made;
}

/*
  If a run was cut short (an error, or Google's time limit) after making a form but before
  saving it, that form sits in the folder unknown to the hub. This finds such forms, and if
  nobody has answered them, unlinks and deletes their answers tab and moves the form to the
  trash (Drive keeps trash for 30 days). A form with answers is never touched.
*/
function cleanUpUnfinishedForms_(folder) {
  const known = new Set(Object.values(getMeetForms_()).flatMap(forms => Object.values(forms).map(saved => saved.id)));
  const files = folder.getFilesByType(MimeType.GOOGLE_FORMS);
  while (files.hasNext()) {
    const file = files.next();
    if (known.has(file.getId())) continue;
    const form = FormApp.openById(file.getId());
    if (form.getResponses().length) continue;
    const tab = answersTabFor_(file.getId());
    form.removeDestination();
    if (tab) SpreadsheetApp.getActive().deleteSheet(tab);
    file.setTrashed(true);
    formTabsThisRun_ = null; // a tab is gone: look the links up again next time
  }
}

// "Meet #1 Availability (Fri, Dec 4)"
function formTitle_(meet, kind) {
  return `${meet.name} ${KINDS[kind].label} (${meet.day})`;
}

// "Meet #1 Availability answers": the hidden tab a meet's form saves into.
const answersTabName_ = (meet, kind) => `${meet.name} ${KINDS[kind].tab}`;

// "Triple Dual at Prince William Aquatic Center, 6:00 PM"
function meetLine_(meet) {
  const [h, m] = meet.startTime.split(':').map(Number);
  const time = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return `${meet.type} at ${meet.locationFull}, ${time}`;
}

// "2026-12-02" → "Wednesday, Dec 2"
function prettyDate_(iso) {
  const [y, mo, d] = iso.split('-').map(Number);
  return Utilities.formatDate(new Date(y, mo - 1, d, 12), TIME_ZONE, 'EEEE, MMM d');
}

function makeAvailabilityForm_(meet, folder) {
  const form = FormApp.create(formTitle_(meet, 'availability'));
  form.setDescription(availabilityDescription_(meet));
  baseSettings_(form, 'Thanks! Coach has your answer. Plans change? Fill it in again: your newest answer counts.');
  setAvailabilityEmail_(form);

  const swimmer = form.addListItem().setTitle(Q.swimmer).setRequired(true);
  const canSwim = form.addMultipleChoiceItem().setTitle(Q.canSwim).setRequired(true);
  form.addParagraphTextItem().setTitle(Q.notes);
  // Yes → the event requests page (both picks required). No → done, no events asked.
  const requests = form.addPageBreakItem().setTitle(REQUESTS_PAGE_TITLE).setHelpText(REQUESTS_PAGE_HELP);
  form.addListItem().setTitle(Q.first).setChoiceValues(EVENT_CHOICES).setRequired(true);
  form.addListItem().setTitle(Q.second).setChoiceValues(EVENT_CHOICES).setRequired(true);
  canSwim.setChoices([canSwim.createChoice('Yes', requests), canSwim.createChoice('No', FormApp.PageNavigationType.SUBMIT)]);

  return finishForm_(form, meet, 'availability', swimmer, folder);
}

const availabilityDescription_ = meet =>
  `${meetLine_(meet)}.\nAnswer by ${prettyDate_(meet.availabilityCloses)}. Plans change? Fill it in again: your newest answer counts.`;

function makeSignOutForm_(meet, folder) {
  const form = FormApp.create(formTitle_(meet, 'signOut'));
  form.setDescription(signOutDescription_(meet));
  baseSettings_(form, 'Thanks! Coach will see this on the roll call for the trip home.');
  form.setCollectEmail(true);

  const swimmers = form.addCheckboxItem().setTitle(Q.swimmers).setHelpText('Siblings: check each one.').setRequired(true);
  form.addTextItem().setTitle(Q.consent).setRequired(true);
  form.addTextItem().setTitle(Q.releasedTo).setHelpText('The adult your swimmer will leave with.').setRequired(true);
  form.addCheckboxItem().setTitle(Q.acknowledge).setChoiceValues(['Yes']).setRequired(true);

  return finishForm_(form, meet, 'signOut', swimmers, folder);
}

const signOutDescription_ = meet =>
  `${meetLine_(meet)}.\nFill this in if your swimmer will leave the meet with you (or another adult you name) ` +
  'instead of riding the bus home.';

// Settings every form shares: anyone with the link can answer (no Google sign-in needed).
function baseSettings_(form, thanks) {
  form.setRequireLogin(false)          // families outside kettlerunswim.org can answer
    .setShowLinkToRespondAgain(true)   // "Submit another response" on the thank-you page
    .setConfirmationMessage(thanks);
  if (typeof form.setPublished === 'function') form.setPublished(true); // newer Forms start unpublished
}

// Links the answers to a hidden tab in this Sheet, files the form in the folder, and returns
// what the hub needs to remember about it.
function finishForm_(form, meet, kind, swimmerItem, folder) {
  const ss = SpreadsheetApp.getActive();
  const tabName = answersTabName_(meet, kind);
  const clash = ss.getSheetByName(tabName); // last season's tab with the same name
  if (clash) clash.setName(`${tabName} (old ${Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd')})`);

  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  SpreadsheetApp.flush();
  const tab = answersTabFor_(form.getId());
  if (tab) tab.setName(tabName).hideSheet();
  DriveApp.getFileById(form.getId()).moveTo(folder);

  setChoices_(swimmerItem, rosterNames_());
  return { id: form.getId(), swimmerItem: swimmerItem.getId() };
}

// The tab a form saves its answers into (found by the form's address, so renaming it is fine).
// Looking up every tab's form is slow, so it's done once per run and remembered; a form linked
// during the run is looked up fresh.
let formTabsThisRun_ = null;
function answersTabFor_(formId) {
  if (!formTabsThisRun_) {
    formTabsThisRun_ = SpreadsheetApp.getActive().getSheets().map(sh => ({ sh, url: sh.getFormUrl() || '' }));
  }
  let found = formTabsThisRun_.find(t => t.url.includes(formId));
  if (!found) {
    const sh = SpreadsheetApp.getActive().getSheets().find(tab => (tab.getFormUrl() || '').includes(formId));
    if (sh) formTabsThisRun_.push(found = { sh, url: sh.getFormUrl() });
  }
  return found ? found.sh : null;
}

// The answers tab for one meet's form, or null.
function meetAnswersTab_(meet, kind) {
  const saved = (getMeetForms_()[meet.date] || {})[kind];
  return saved ? answersTabFor_(saved.id) : null;
}

/*
  Turns on the two schedules (safe to run again: it never makes a second copy):
    nightlyMeets()  around 12–1 AM: makes forms for new meets, opens/closes forms, updates meet tabs
    hourlyForms()   every hour: opens/closes forms only, so a date you change in the meet file
                    reaches the forms within an hour of pushing (the website changes in a minute)
  Set up season and Meets → Update forms now both run this.
*/
function installNightly_() {
  ScriptApp.getProjectTriggers()
    .filter(t => ['nightlyMeets', 'hourlyForms'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('nightlyMeets').timeBased().everyDays(1).atHour(0).nearMinute(15).inTimezone(TIME_ZONE).create();
  ScriptApp.newTrigger('hourlyForms').timeBased().everyHours(1).create();
}

// Every hour: open and close forms by the meet file's dates (nothing else).
function hourlyForms() {
  syncForms_();
  failIfSyncProblems_();
}

function getMeetForms_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty(FORMS_PROPERTY) || '{}');
}


/***** THE WEBSITE'S LINKS *****/

// The text for src/assets/data/forms.json: each meet's date → its forms' links.
function formsJson_() {
  const all = getMeetForms_();
  const lines = Object.keys(all).sort().map(date => {
    const links = {};
    Object.keys(KINDS).forEach(kind => {
      if (all[date][kind]) links[kind] = FormApp.openById(all[date][kind].id).getPublishedUrl().replace(/\?.*$/, '');
    });
    return `  "${date}": ${JSON.stringify(links)}`;
  });
  return `{\n${lines.join(',\n')}\n}`;
}

// Meets → Show website links (also shown at the end of Set up season).
function showFormsJson() {
  if (!Object.keys(getMeetForms_()).length) {
    const ui = SpreadsheetApp.getUi();
    return ui.alert('No meet forms yet',
      'Run KR Hub → Meets → Set up season. If it stopped with an error, send the message to Claude.', ui.ButtonSet.OK);
  }
  const json = formsJson_();
  const html = HtmlService.createHtmlOutput(
    '<p style="font:13px sans-serif">Put this in the repo as <b>src/assets/data/forms.json</b> and push ' +
    '(or send it to Claude). The website\'s Availability and Sign-out links follow once it\'s live.</p>' +
    `<textarea style="width:100%;height:300px;font:11px monospace;white-space:pre" readonly onclick="this.select()">${json}</textarea>`
  ).setWidth(760).setHeight(400);
  SpreadsheetApp.getUi().showModalDialog(html, 'Website form links');
}


/***** EVERY NIGHT *****/

// Run by the trigger around 12–1 AM. Also safe to run any time.
function nightlyMeets() {
  const made = ensureMeetForms_();
  if (made.length) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'KR Swim Hub: new meet forms',
      `The hub made forms for a meet added to the schedule:\n\n${made.join('\n')}\n\n` +
      'Put the new links on the website: in the KR Swim Hub Sheet, KR Hub → Meets → Show website links.');
  }
  syncForms_();
  updateMeetTabs_();
  failIfSyncProblems_();
}

// Meets → Update forms now (after adding a swimmer, or changing a meet).
function updateFormsNow() {
  installNightly_(); // (re)turns on the nightly and hourly updates
  const made = ensureMeetForms_();
  const summary = syncForms_();
  const ui = SpreadsheetApp.getUi();
  ui.alert('Forms updated', (made.length ? `Made new forms:\n${made.join('\n')}\n(Show website links to update the website.)\n\n` : '') + summary, ui.ButtonSet.OK);
}

/*
  Opens or closes every form by date, refreshes the swimmer list on the open ones, and keeps
  titles, descriptions and answer tab names current (a meet renumbered or retimed). Returns a short summary.
*/
function syncForms_() {
  const today = todayISO_();
  const { meets } = fetchSeason_();
  const byDate = new Map(meets.map(m => [m.date, m]));
  const swimmers = rosterNames_();
  const open = [];
  const problems = []; // one form going wrong never stops the others; problems are reported at the end

  Object.entries(getMeetForms_()).forEach(([date, forms]) => {
    const meet = byDate.get(date); // undefined if the meet was taken off the schedule or moved
    Object.keys(KINDS).forEach(kind => {
      if (!forms[kind]) return;
      const label = meet ? formTitle_(meet, kind) : `${date} ${KINDS[kind].label}`;
      try {
        const form = FormApp.openById(forms[kind].id);
        const closesAfter = meet && (kind === 'availability' ? meet.availabilityCloses : meet.date);
        const notOpenYet = meet && kind === 'availability' && meet.availabilityOpens && today < meet.availabilityOpens;
        // Closed: Google shows its own "no longer accepting responses" page. (A custom note can't
        // be set on these forms: Google refuses it with "Invalid data updating form". The website
        // only links open forms, so people rarely see a closed one anyway.)
        if (!meet || meet.status || today > closesAfter || notOpenYet) {
          if (form.isAcceptingResponses()) form.setAcceptingResponses(false);
          return;
        }
        if (form.getTitle() !== formTitle_(meet, kind)) form.setTitle(formTitle_(meet, kind));
        const tab = answersTabFor_(forms[kind].id);
        if (tab && tab.getName() !== answersTabName_(meet, kind)) tab.setName(answersTabName_(meet, kind));
        const description = kind === 'availability' ? availabilityDescription_(meet) : signOutDescription_(meet);
        if (form.getDescription() !== description) form.setDescription(description);
        if (kind === 'availability') updateEventQuestions_(form);
        setChoices_(form.getItemById(forms[kind].swimmerItem), swimmers);
        if (!form.isAcceptingResponses()) form.setAcceptingResponses(true);
        open.push(formTitle_(meet, kind));
      } catch (e) {
        problems.push(`${label}: ${e.message}`);
      }
    });
  });
  lastSyncProblems_ = problems;

  // Mail's "no answer: Meet #2" group follows the soonest meet still taking answers.
  const nextOpen = meets.find(m => !m.status && (!m.availabilityOpens || m.availabilityOpens <= today) &&
    today <= m.availabilityCloses && (getMeetForms_()[m.date] || {}).availability);
  const props = PropertiesService.getScriptProperties();
  if (nextOpen) props.setProperty(NEXT_OPEN_PROPERTY, JSON.stringify({ date: nextOpen.date, name: nextOpen.name }));
  else props.deleteProperty(NEXT_OPEN_PROPERTY);

  return `${swimmers.length} swimmers in the forms.\nOpen now:\n${open.join('\n') || '(none)'}` +
    (problems.length ? `\n\nPROBLEMS (send these to Claude):\n${problems.join('\n')}` : '');
}

// The problems from the last syncForms_ run. The nightly and hourly runs fail at the very end if
// there were any, AFTER every other form is done, so Google emails you the list.
let lastSyncProblems_ = [];
function failIfSyncProblems_() {
  if (lastSyncProblems_.length) throw new Error(`Some forms couldn't be updated:\n${lastSyncProblems_.join('\n')}`);
}

/*
  Brings an availability form up to date (forms made before a change get it too): the required
  Email box, both event picks required, the current event list plus "I don't care", and the
  event page's help text. Only changes what's different, so it's quick when nothing changed.
*/
function updateEventQuestions_(form) {
  setAvailabilityEmail_(form);
  form.getItems().forEach(item => {
    if (item.getType() === FormApp.ItemType.PAGE_BREAK && item.getTitle() === REQUESTS_PAGE_TITLE) {
      const page = item.asPageBreakItem();
      if (page.getHelpText() !== REQUESTS_PAGE_HELP) page.setHelpText(REQUESTS_PAGE_HELP);
    }
    if (item.getType() === FormApp.ItemType.LIST && [Q.first, Q.second].includes(item.getTitle())) {
      const list = item.asListItem();
      if (list.getChoices().map(c => c.getValue()).join('|') !== EVENT_CHOICES.join('|')) list.setChoiceValues(EVENT_CHOICES);
      if (!list.isRequired()) list.setRequired(true);
    }
  });
}

function closeAllForms_() {
  Object.values(getMeetForms_()).forEach(forms => Object.values(forms).forEach(saved => {
    try { FormApp.openById(saved.id).setAcceptingResponses(false); } catch (e) {}
  }));
}

/*
  Replaces a dropdown's or checkbox list's choices. Works with both kinds of question object
  Apps Script hands out: a plain "Item" (from form.getItemById, which must be turned into a
  ListItem or CheckboxItem with asListItem()/asCheckboxItem() first), or a question that's
  already a ListItem/CheckboxItem (from form.addListItem(), which has setChoiceValues itself).
*/
function setChoices_(item, values) {
  if (!values.length) return; // a list can't be empty; leave it as it was
  let question = item;
  if (typeof item.setChoiceValues !== 'function') {
    question = item.getType() === FormApp.ItemType.CHECKBOX ? item.asCheckboxItem() : item.asListItem();
  }
  question.setChoiceValues(values);
}

// Active swimmers (not staff) as "Allen, Mckenzie", sorted by last name, like the entries and Team Manager.
// Read once per run (Set up season fills many forms; the Roster doesn't change meanwhile).
let rosterNamesThisRun_ = null;
function rosterNames_() {
  if (!rosterNamesThisRun_) {
    rosterNamesThisRun_ = readRoster_()
      .filter(c => c.active && !c.staff && c.first && c.lastName)
      .map(c => `${c.lastName}, ${c.first}`)
      .sort((a, b) => a.localeCompare(b));
  }
  return rosterNamesThisRun_;
}

// The newest season from the website: { season: "2026-2027", meets: [...] }, each meet with
// the build's form details (name, day, availabilityCloses, signOut).
function fetchSeason_() {
  const get = path => JSON.parse(UrlFetchApp.fetch(`${SITE}/assets/meets/${path}`).getContentText());
  const index = get('meets-index.json');
  const data = get(index.seasons[0].file);
  const meets = data.meets || [];
  if (meets.length && !meets[0].day) {
    throw new Error('The website\'s meet file has no form details yet. Push the latest site code (scripts/data.mjs) first.');
  }
  return { season: data.season || index.seasons[0].season, meets };
}

function todayISO_() {
  return Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
}


/***** THE "NO ANSWER" EMAIL GROUP *****/

/*
  Adds "no answer: Meet #2" to every Active swimmer (not staff) who hasn't answered the
  availability form for the soonest meet still taking answers. readRoster_ (Roster.gs) calls
  this, so the group shows up in Mail like "missing forms", and disappears once everyone answers.
*/
function addNoAnswerGroup_(rows) {
  const saved = PropertiesService.getScriptProperties().getProperty(NEXT_OPEN_PROPERTY);
  if (!saved) return;
  const meet = JSON.parse(saved);
  const answered = new Set(latestAnswers_(meet).keys());
  rows.forEach(c => {
    if (c.active && !c.staff && c.first && c.lastName && !answered.has(`${c.lastName}, ${c.first}`)) {
      c.groups.push(`no answer: ${meet.name}`);
    }
  });
}

// Every swimmer's newest availability answer for one meet:
//   "Allen, Mckenzie" → { canSwim, notes, first, second, at, email }
//   (at = when they answered, in milliseconds; email = the address typed into the form)
function latestAnswers_(meet) {
  const answers = new Map();
  const sh = meetAnswersTab_(meet, 'availability');
  if (!sh || sh.getLastRow() < 2) return answers;
  const data = sh.getDataRange().getValues();
  const header = data.shift().map(h => String(h).trim());
  const col = h => header.indexOf(h);
  data
    .sort((a, b) => new Date(a[0]) - new Date(b[0])) // oldest first, so the newest wins below
    .forEach(r => answers.set(String(r[col(Q.swimmer)]), {
      at: new Date(r[0]).getTime(),
      email: String(r[col(EMAIL_COLUMN)] || '').trim().toLowerCase(), // '' for answers from before email was asked
      canSwim: String(r[col(Q.canSwim)] || ''),
      notes: String(r[col(Q.notes)] || ''),
      first: String(r[col(Q.first)] || ''),
      second: String(r[col(Q.second)] || '')
    }));
  return answers;
}


/***** A TAB PER MEET *****/

/*
  Each meet gets a tab named after it ("Meet #1", "Districts"), copied from the hidden
  "Meet template" tab:

    rows 1–3  the meet, how many are going (boys, girls), not going, no answer, and when the
              swimmer list last updated from the form
    A–M       the entries grid (same layout as last season's entries sheets):
                F–I  Entry / Leg 1–4: who swims for points (a relay's four legs, in order)
                J–M  Exhibition 1–4: extra swimmers who swim but don't score. Individual events
                     only: on relay rows these cells are gray and won't take a name.
              The name dropdowns list only swimmers marked Going = Yes: boys in boys' events,
              girls in girls' events.
    O–AA      one row per swimmer: Team, Going, their requests and notes, who they're signed out
              to (away meets, updates by itself), how many individual / total events you've
              entered (exhibition swims count), and Race #1–4 filled in from the grid as you
              type, in event order ("100 Free (exhibition)").
              Red = over 2 individual or 4 total events, entered but not going, or the same
              swimmer twice in one event.
    AC–AE     hidden working columns: when each row's answer came in, and the going lists the
              dropdowns read
    AF–AG     roll call's Bus there / Bus home (RollCall.gs), added the first time it's opened

  When it's made: the night the meet's availability closes, or earlier with Meets → Make or
  update next meet's tab.

  It keeps itself up to date until meet day: every night (and whenever you use that menu item)
  the swimmer list takes in new form answers. Your entries are never touched, and neither is
  anything you changed in the list, EXCEPT when that swimmer sends a newer answer: their row then
  shows the new answer. New swimmers on the Roster are added at the bottom.

  To change the layout for every future meet: unhide "Meet template" (menu View → Hidden
  sheets → Meet template), edit the grid, then hide it again (right-click its tab → Hide sheet).
  Add or remove event ROWS freely (up to row 100); don't add or move columns, because the code
  finds everything by the column numbers just below.
*/
const MEET_TEMPLATE_SHEET = 'Meet template';
const GRID_TOP = 6;      // first event row (row 5 holds the headings)
const GRID_BOTTOM = 100; // formulas look this far down, so the template can grow
const LIST_TOP = 6;      // first swimmer row
const LIST_BOTTOM = 200;

// Where everything is, by column number (A = 1, Z = 26, AA = 27). The one place to change it.
const ENTRY_COLUMN = 6;        // F–I  Entry / Leg 1–4
const EXH_COLUMN = 10;         // J–M  Exhibition 1–4
const GRID_WIDTH = 13;         // the grid is A–M (N is a narrow gap)
const LIST_COLUMN = 15;        // O    the swimmer list starts here
const LIST_HEADERS = ['Swimmer', 'Team', 'Going', '1st choice', '2nd choice', 'Notes', 'Signed out to',
  'Ind', 'Total', 'Race #1', 'Race #2', 'Race #3', 'Race #4']; // O → AA (a 5th race spills into AB)
const ANSWERED_COLUMN = 29;    // AC (hidden): when each row's form answer came in
const GOING_LISTS_COLUMN = 30; // AD, AE (hidden): boys going, girls going, for the dropdowns
const GREEN = '#00573f';
const RED_FLAG = '#f4c7c3';

// A list column's number from its heading: listColumn_('Going') is 17 (column Q).
const listColumn_ = heading => LIST_COLUMN + LIST_HEADERS.indexOf(heading);
// The same as letters, for formulas: listLetter_('Going') is "Q".
const listLetter_ = heading => columnLetter_(listColumn_(heading));

// Column number → letters: 1 → "A", 26 → "Z", 27 → "AA".
function columnLetter_(n) {
  let letters = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + (n - 1) % 26) + letters;
  return letters;
}

// A whole-column range for formulas, from `top` down: ("F", "M", 6, 100) → "$F$6:$M$100".
const absRange_ = (from, to, top, bottom) => `$${from}$${top}:$${to}$${bottom}`;

// Every night: makes the tab for a meet whose availability just closed, and updates the
// tabs of meets still to come.
function updateMeetTabs_() {
  const ss = SpreadsheetApp.getActive();
  const today = todayISO_();
  const meets = fetchSeason_().meets;
  upgradeMeetTabs_(meets);
  meets
    .filter(m => !m.status && today <= m.date)
    .forEach(meet => {
      const tab = ss.getSheetByName(meet.name);
      if (tab) refreshMeetTab_(tab, meet);
      else if (today > meet.availabilityCloses) makeMeetTab_(meet);
    });
}

// Meets → Make or update next meet's tab. Makes it if there isn't one yet; otherwise brings in
// the newest answers (keeping your entries and changes). Either way, opens the tab.
function makeOrUpdateNextMeetTab() {
  const today = todayISO_();
  const meets = fetchSeason_().meets;
  upgradeMeetTabs_(meets);
  const meet = meets.find(m => !m.status && today <= m.date);
  const ui = SpreadsheetApp.getUi();
  if (!meet) return ui.alert('No meets left this season.');
  const ss = SpreadsheetApp.getActive();
  let tab = ss.getSheetByName(meet.name);
  if (tab) refreshMeetTab_(tab, meet);
  else tab = makeMeetTab_(meet);
  ss.setActiveSheet(tab);
  SpreadsheetApp.getActive().toast(`${meet.name} is up to date with the form.`, 'KR Swim Hub', 5);
}

// "Meet #1"'s heading: "Fri, Dec 4, Triple Dual at Prince William Aquatic Center"
const meetSubtitle_ = meet => `${meet.day}, ${meet.type} at ${meet.locationFull}`;

function makeMeetTab_(meet) {
  const ss = SpreadsheetApp.getActive();
  const template = ss.getSheetByName(MEET_TEMPLATE_SHEET) || makeMeetTemplate_();
  ensureMeetLayout_(template);
  const sh = template.copyTo(ss).setName(meet.name);
  sh.showSheet();

  writeMeetHeader_(sh, meet);

  // Going: a Yes/No dropdown, with room to add a swimmer by hand at the bottom.
  sh.getRange(LIST_TOP, listColumn_('Going'), LIST_BOTTOM - LIST_TOP + 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Yes', 'No']).setAllowInvalid(false).build());
  writeGoingLists_(sh);
  setGridDropdowns_(sh);
  if (!meet.signOut) sh.getRange(LIST_TOP - 1, listColumn_('Signed out to')).setValue('Signed out to (home pool: none needed)');
  setMeetColors_(sh);

  // The swimmers, the first time: going first, girls then boys, then by last name (the order
  // of Team Manager's entries report). After this, refreshMeetTab_ keeps the order you see.
  const answers = latestAnswers_(meet);
  const order = { Yes: 0, '': 1, No: 2 };
  const rows = meetSwimmers_()
    .map(c => ({ c, a: answers.get(c.name) }))
    .sort((x, y) => order[x.a ? x.a.canSwim : ''] - order[y.a ? y.a.canSwim : ''] ||
      (x.c.team === 'Girls' ? 0 : 1) - (y.c.team === 'Girls' ? 0 : 1) || x.c.name.localeCompare(y.c.name));
  writeSwimmerRows_(sh, meet, LIST_TOP, rows);
  stampUpdated_(sh, meet);
  return sh;
}

// The two hidden going lists the entry dropdowns read (AD boys, AE girls; a swimmer with no Team
// on the Roster is in both), then hides the working columns AC–AE.
function writeGoingLists_(sh) {
  const name = absRange_(listLetter_('Swimmer'), listLetter_('Swimmer'), LIST_TOP, LIST_BOTTOM);
  const team = absRange_(listLetter_('Team'), listLetter_('Team'), LIST_TOP, LIST_BOTTOM);
  const going = absRange_(listLetter_('Going'), listLetter_('Going'), LIST_TOP, LIST_BOTTOM);
  sh.getRange(LIST_TOP - 1, GOING_LISTS_COLUMN, 1, 2).setValues([['Boys going', 'Girls going']]);
  sh.getRange(LIST_TOP, GOING_LISTS_COLUMN, 1, 2).setFormulas([[
    `=IFERROR(FILTER(${name},${going}="Yes",${team}<>"Girls"),"")`,
    `=IFERROR(FILTER(${name},${going}="Yes",${team}<>"Boys"),"")`
  ]]);
  sh.hideColumns(ANSWERED_COLUMN, 3);
}

/*
  The entry dropdowns. On each event row, the names come from the going list for that row's
  gender. Exhibition cells take a name on individual events (and diving) only: on relay rows they
  refuse anything typed.
  setDataValidations (with an s) sets the whole grid's rules in one go: one rule per cell, in
  rows and columns like the cells themselves, null meaning "no rule".
*/
function setGridDropdowns_(sh) {
  const n = GRID_BOTTOM - GRID_TOP + 1;
  const goingRule = column => SpreadsheetApp.newDataValidation()
    .requireValueInRange(sh.getRange(LIST_TOP, column, LIST_BOTTOM - LIST_TOP + 1, 1), true).setAllowInvalid(false)
    .setHelpText(`Only swimmers marked Going = Yes. Change Going in column ${listLetter_('Going')} to add someone.`).build();
  const byGender = { Boys: goingRule(GOING_LISTS_COLUMN), Girls: goingRule(GOING_LISTS_COLUMN + 1) };
  const noExhibition = SpreadsheetApp.newDataValidation().requireFormulaSatisfied('=FALSE').setAllowInvalid(false)
    .setHelpText('Exhibition swims are for individual events only.').build();

  const rules = sh.getRange(GRID_TOP, 1, n, 2).getValues().map(([type, gender]) => {
    const rule = byGender[gender] || null;
    const exhibition = type === 'Relay' ? noExhibition : rule;
    return [rule, rule, rule, rule, exhibition, exhibition, exhibition, exhibition];
  });
  sh.getRange(GRID_TOP, ENTRY_COLUMN, n, 8).setDataValidations(rules);
}

// Red flags and Going colors (conditional formatting: colors that follow the values).
function setMeetColors_(sh) {
  const range = a1 => sh.getRange(a1);
  const rule = () => SpreadsheetApp.newConditionalFormatRule();
  const name = listLetter_('Swimmer'), going = listLetter_('Going'), ind = listLetter_('Ind'), total = listLetter_('Total');
  const first = columnLetter_(ENTRY_COLUMN), last = columnLetter_(GRID_WIDTH);
  sh.setConditionalFormatRules([
    // Over 2 individual or 4 total events
    rule().whenFormulaSatisfied(`=OR($${ind}${LIST_TOP}>2,$${total}${LIST_TOP}>4)`).setBackground(RED_FLAG)
      .setRanges([range(`${ind}${LIST_TOP}:${total}${LIST_BOTTOM}`)]).build(),
    // Entered but not going
    rule().whenFormulaSatisfied(`=AND($${total}${LIST_TOP}>0,$${going}${LIST_TOP}<>"Yes")`).setBackground(RED_FLAG)
      .setRanges([range(`${name}${LIST_TOP}:${name}${LIST_BOTTOM}`)]).build(),
    // The same swimmer twice in one event (two legs of a relay, or entered and exhibition)
    rule().whenFormulaSatisfied(`=AND(${first}${GRID_TOP}<>"",COUNTIF($${first}${GRID_TOP}:$${last}${GRID_TOP},${first}${GRID_TOP})>1)`)
      .setBackground(RED_FLAG).setRanges([range(`${first}${GRID_TOP}:${last}${GRID_BOTTOM}`)]).build(),
    rule().whenTextEqualTo('Yes').setBackground('#d9ead3').setRanges([range(`${going}${LIST_TOP}:${going}${LIST_BOTTOM}`)]).build(),
    rule().whenTextEqualTo('No').setFontColor('#999999').setRanges([range(`${going}${LIST_TOP}:${going}${LIST_BOTTOM}`)]).build()
  ]);
}

/*
  Brings a meet tab's swimmer list up to date without touching your entries:
  - a swimmer whose newest form answer is newer than the one in their row gets the new answer
    (Going, 1st and 2nd choice, notes); everyone else's row stays exactly as you left it
  - Team is copied from the Roster again (in case you filled it in since)
  - swimmers new to the Roster are added at the bottom
*/
function refreshMeetTab_(sh, meet) {
  ensureMeetLayout_(sh, meet);
  writeMeetHeader_(sh, meet);
  if (!sh.isColumnHiddenByUser(ANSWERED_COLUMN)) sh.hideColumns(ANSWERED_COLUMN);
  const answers = latestAnswers_(meet);
  const n = LIST_BOTTOM - LIST_TOP + 1;
  const list = sh.getRange(LIST_TOP, LIST_COLUMN, n, 6).getValues();         // Swimmer → Notes
  const answered = sh.getRange(LIST_TOP, ANSWERED_COLUMN, n, 1).getValues(); // AC
  const rowOf = new Map(list.map((r, i) => [String(r[0]), i]).filter(([name]) => name));
  const teams = new Map(meetSwimmers_().map(c => [c.name, c.team]));

  list.forEach((r, i) => {
    const name = String(r[0]);
    if (!name) return;
    if (teams.has(name)) r[1] = teams.get(name);
    const a = answers.get(name);
    const before = answered[i][0] instanceof Date ? answered[i][0].getTime() : Number(answered[i][0]) || 0;
    if (a && a.at > before) {
      r[2] = a.canSwim; r[3] = a.first; r[4] = a.second; r[5] = a.notes;
      answered[i][0] = new Date(a.at);
    }
  });
  sh.getRange(LIST_TOP, LIST_COLUMN, n, 6).setValues(list);
  sh.getRange(LIST_TOP, ANSWERED_COLUMN, n, 1).setValues(answered);

  // The "answered from someone else's email" notes, recomputed for every swimmer. A note you
  // added yourself on a name is left alone.
  const owners = emailOwners_();
  const names = sh.getRange(LIST_TOP, LIST_COLUMN, n, 1);
  const notes = names.getNotes().map((note, i) => {
    const name = String(list[i][0]);
    if (note[0] && !note[0].startsWith(ANSWER_NOTE_START)) return note;
    return [name ? answerNote_(name, answers.get(name), owners) : ''];
  });
  names.setNotes(notes);

  const added = meetSwimmers_().filter(c => !rowOf.has(c.name)).map(c => ({ c, a: answers.get(c.name) }));
  const empty = list.findIndex(r => !r[0]);
  if (added.length && empty >= 0) writeSwimmerRows_(sh, meet, LIST_TOP + empty, added);
  stampUpdated_(sh, meet);
}

// Rows 1–2: the meet, and the counts (formulas, so they follow your changes to Going).
// Also labels the hidden "Answered" column. Rewritten on every update, so a layout change here
// reaches tabs made earlier.
function writeMeetHeader_(sh, meet) {
  const col = h => `$${listLetter_(h)}$${LIST_TOP}:$${listLetter_(h)}`;
  const L = col('Team'), M = col('Going'), K = col('Swimmer');
  const going = `COUNTIF(${M},"Yes")`;
  const boys = `COUNTIFS(${M},"Yes",${L},"Boys")`;
  const girls = `COUNTIFS(${M},"Yes",${L},"Girls")`;
  sh.getRange('A1').setValue(`${meet.name}: ${meetSubtitle_(meet)}`);
  sh.getRange('A2').setFormula(
    `="Going: "&${going}&" ("&${boys}&" boys, "&${girls}&" girls). Not going: "&COUNTIF(${M},"No")&` +
    `". No answer: "&COUNTIFS(${K},"<>",${M},"")&"."` +
    `&IF(${going}>${boys}+${girls},"   "&(${going}-${boys}-${girls})&" going with no Team on the Roster: fill it in, then Meets → Make or update next meet's tab.","")`);
  sh.getRange(LIST_TOP - 1, ANSWERED_COLUMN).setValue('Answered');
}

// Active swimmers (not staff) for a meet tab: { name: "Allen, Mckenzie", team }.
function meetSwimmers_() {
  return readRoster_()
    .filter(c => c.active && !c.staff && c.first && c.lastName)
    .map(c => ({ name: `${c.lastName}, ${c.first}`, team: c.team }));
}

// Writes swimmer rows starting at `top`: their answer (if any), the formulas, and when they answered.
function writeSwimmerRows_(sh, meet, top, rows) {
  if (!rows.length) return;
  sh.getRange(top, LIST_COLUMN, rows.length, 6).setValues(rows.map(({ c, a }) =>
    [c.name, c.team, a ? a.canSwim : '', a ? a.first : '', a ? a.second : '', a ? a.notes : '']));
  sh.getRange(top, listColumn_('Signed out to'), rows.length, 1).setFormulas(rows.map((_, i) =>
    [meet.signOut ? signedOutFormula_(top + i, meet) : '']));
  writeCountFormulas_(sh, top, rows.length);
  sh.getRange(top, ANSWERED_COLUMN, rows.length, 1).setValues(rows.map(({ a }) => [a ? new Date(a.at) : '']));
  const owners = emailOwners_();
  sh.getRange(top, LIST_COLUMN, rows.length, 1).setNotes(rows.map(({ c, a }) => [answerNote_(c.name, a, owners)]));
}

// Ind, Total and Race #1 (which spills into Race #2–4) for `count` swimmer rows from `top`.
// Entries and exhibition swims both count.
function writeCountFormulas_(sh, top, count) {
  const grid = absRange_(columnLetter_(ENTRY_COLUMN), columnLetter_(GRID_WIDTH), GRID_TOP, GRID_BOTTOM);
  const types = absRange_('A', 'A', GRID_TOP, GRID_BOTTOM);
  sh.getRange(top, listColumn_('Ind'), count, 3).setFormulas(Array.from({ length: count }, (_, i) => {
    const name = `$${listLetter_('Swimmer')}${top + i}`;
    return [
      `=IF(${name}="","",SUMPRODUCT((${grid}=${name})*(${types}="Individual")))`,
      `=IF(${name}="","",COUNTIF(${grid},${name}))`,
      racesFormula_(top + i)
    ];
  }));
}

/*
  A quiet check on who filled in a swimmer's availability. The form asks for an email (typed, not
  verified). If that email is on the Roster for a DIFFERENT swimmer or family, the swimmer's name
  on the meet tab gets a note (the small black triangle in the cell's corner; hover to read it).
  Nothing is flagged when the email isn't on the Roster at all, so swimmers whose own email you
  haven't added don't set it off, and siblings who share a parent's email don't either.
*/
const ANSWER_NOTE_START = 'Answered from ';

function answerNote_(name, answer, owners) {
  if (!answer || !answer.email) return '';
  const owner = owners.get(answer.email);
  if (!owner || owner.has(name)) return '';
  return `${ANSWER_NOTE_START}${answer.email}, which is on the Roster for ${[...owner].join(' and ')}, ` +
    `not ${name}. Worth checking with them.`;
}

// Every email on the Roster → the swimmers it belongs to (their own email or a parent's).
function emailOwners_() {
  const owners = new Map();
  readRoster_().filter(c => !c.staff && c.first && c.lastName).forEach(c => {
    const name = `${c.lastName}, ${c.first}`;
    [c.swimmerEmail, ...c.parents].filter(Boolean).forEach(email => {
      if (!owners.has(email)) owners.set(email, new Set());
      owners.get(email).add(name);
    });
  });
  return owners;
}

// Row 3: when the list last took in form answers, and until when it keeps doing that.
function stampUpdated_(sh, meet) {
  const now = Utilities.formatDate(new Date(), TIME_ZONE, 'MMM d, h:mm a');
  sh.getRange('A3').setValue(
    `Swimmer list updated from the form ${now}. It updates every night until meet day (or Meets → Make or update next meet's tab). ` +
    'Your entries and changes stay; a newer form answer from a swimmer updates their row. ' +
    'Red: over 2 individual or 4 total events (exhibition swims count), entered but not going, or the same swimmer twice in one event.');
}

/*
  Race #1–4 for the swimmer in row r, in event order, like last season's Athlete Summary:
  "200 Medley Relay (A-1)", "200 IM", "100 Free (exhibition)", "400 Free Relay (A-4)".
  How it works: for each grid row, MMULT turns "which of F–I has this name" into the leg number
  (1–4, or 0 if not there), and counts the name in J–M (exhibition). Rows with either become the
  event's name (plus relay letter and leg, or "exhibition"), FILTER drops the empty ones, and
  TRANSPOSE lays them out sideways. A fifth race spills into column AB, which is your cue that
  someone has too many.
*/
function racesFormula_(r) {
  const col = c => columnLetter_(c);
  const entries = absRange_(col(ENTRY_COLUMN), col(ENTRY_COLUMN + 3), GRID_TOP, GRID_BOTTOM);
  const exhibition = absRange_(col(EXH_COLUMN), col(EXH_COLUMN + 3), GRID_TOP, GRID_BOTTOM);
  const D = absRange_('D', 'D', GRID_TOP, GRID_BOTTOM), E = absRange_('E', 'E', GRID_TOP, GRID_BOTTOM);
  const name = `$${listLetter_('Swimmer')}${r}`;
  return `=IF(${name}="","",ARRAYFORMULA(LET(leg,MMULT(--(${entries}=${name}),SEQUENCE(4)),` +
    `exh,MMULT(--(${exhibition}=${name}),SEQUENCE(4,1,1,0)),` +
    `race,IF(leg>0,${D}&IF(${E}<>""," ("&${E}&"-"&leg&")",""),IF(exh>0,${D}&" (exhibition)","")),` +
    `IFERROR(TRANSPOSE(FILTER(race,race<>"")),""))))`;
}

/*
  Who the swimmer in row r is released to at this meet: the newest matching answer in the meet's
  Sign-out answers tab. It updates by itself as parents fill in the form. A checkbox answer lists
  every swimmer checked, separated by ", ", so REGEXMATCH looks for the whole name between
  commas, never part of a longer one ("Ege, Jon" doesn't match "Ege, Jonathan").
*/
function signedOutFormula_(r, meet) {
  const sh = meetAnswersTab_(meet, 'signOut');
  if (!sh) return '';
  const header = headerRow_(sh);
  const letter = h => {
    const i = header.indexOf(h);
    if (i < 0) throw new Error(`The "${sh.getName()}" tab is missing the "${h}" column.`);
    return columnLetter_(i + 1);
  };
  const col = h => `'${sh.getName()}'!$${letter(h)}$2:$${letter(h)}`;
  const name = `$${listLetter_('Swimmer')}${r}`;
  return `=IF(${name}="","",IFERROR(INDEX(SORT(FILTER({${col('Timestamp')},${col(Q.releasedTo)}},` +
    `REGEXMATCH(${col(Q.swimmers)},"(^|, )"&${name}&"(,|$)")),1,FALSE),1,2),""))`;
}

// The first time: builds the hidden "Meet template" tab with last season's entries grid.
function makeMeetTemplate_() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.insertSheet(MEET_TEMPLATE_SHEET);

  // Boys then girls for each event, numbered 1–24 like the meet program.
  const rows = [];
  let number = 1;
  const add = (type, event, relays) => ['Boys', 'Girls'].forEach(gender => {
    (relays || ['']).forEach(relay => rows.push([type, gender, `Event #${number}`, event, relay]));
    number++;
  });
  add('Relay', '200 Medley Relay', ['A', 'B']);
  add('Individual', '200 Free');
  add('Individual', '200 IM');
  add('Individual', '50 Free');
  add('Diving', 'Diving');
  add('Individual', '100 Fly');
  add('Individual', '100 Free');
  add('Individual', '500 Free');
  add('Relay', '200 Free Relay', ['A', 'B']);
  add('Individual', '100 Back');
  add('Individual', '100 Breast');
  add('Relay', '400 Free Relay', ['A', 'B']);

  ensureSize_(sh, LIST_BOTTOM, GOING_LISTS_COLUMN + 1);
  sh.getRange('A1').setValue('(meet name)').setFontSize(14).setFontWeight('bold');
  sh.getRange('A2:A3').setFontColor('#555555');
  const gridHeaders = ['Event Type', 'Gender', 'Event #', 'Event', 'Relay', 'Entry / Leg 1', 'Entry / Leg 2', 'Entry / Leg 3', 'Entry / Leg 4'];
  sh.getRange(GRID_TOP - 1, 1, 1, 9).setValues([gridHeaders]);
  sh.getRange(LIST_TOP - 1, LIST_COLUMN, 1, LIST_HEADERS.length).setValues([LIST_HEADERS]);
  [sh.getRange(GRID_TOP - 1, 1, 1, 9), sh.getRange(LIST_TOP - 1, LIST_COLUMN, 1, LIST_HEADERS.length)].forEach(r =>
    r.setBackground(GREEN).setFontColor('#ffffff').setFontWeight('bold'));
  sh.getRange(GRID_TOP, 1, rows.length, 5).setValues(rows).setFontColor('#555555');
  sh.getRange(GRID_TOP, 1, rows.length, 9).setBorder(true, true, true, true, true, true, '#dddddd', SpreadsheetApp.BorderStyle.SOLID);
  rows.forEach((row, i) => { if (row[0] === 'Relay') sh.getRange(GRID_TOP + i, 1, 1, 9).setBackground('#f3f6f4'); });
  formatExhibitionColumns_(sh);

  [80, 55, 70, 125, 45, 135, 135, 135, 135].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setColumnWidth(GRID_WIDTH + 1, 20); // the gap
  [135, 50, 50, 80, 80, 180, 150, 35, 40, 150, 150, 150, 150].forEach((w, i) => sh.setColumnWidth(LIST_COLUMN + i, w));
  sh.setFrozenRows(5);
  sh.hideSheet();
  return sh;
}

// Exhibition 1–4 (J–M): headings, widths and lines, and gray on relay rows.
function formatExhibitionColumns_(sh) {
  sh.getRange(GRID_TOP - 1, EXH_COLUMN, 1, 4).setValues([['Exhibition 1', 'Exhibition 2', 'Exhibition 3', 'Exhibition 4']])
    .setBackground(GREEN).setFontColor('#ffffff').setFontWeight('bold');
  const types = sh.getRange(GRID_TOP, 1, GRID_BOTTOM - GRID_TOP + 1, 1).getValues().map(r => String(r[0]).trim());
  const rows = types.reduce((last, t, i) => (t ? i + 1 : last), 0); // down to the last event
  if (rows) {
    const cells = sh.getRange(GRID_TOP, EXH_COLUMN, rows, 4);
    cells.setBorder(true, true, true, true, true, true, '#dddddd', SpreadsheetApp.BorderStyle.SOLID);
    cells.setBackgrounds(types.slice(0, rows).map(t => Array(4).fill(t === 'Relay' ? '#e3e3e3' : null)));
  }
  for (let c = EXH_COLUMN; c < EXH_COLUMN + 4; c++) sh.setColumnWidth(c, 125);
}

/*
  December 2026: the grid got Exhibition 1–4 in J–M, so everything from the old column K onward
  moved 4 columns right. A tab made before that is moved the first time the hub touches it.
  Sheets' own "insert 4 columns after I" does the moving: your entries, the swimmer list and its
  formulas, the hidden columns and roll call's columns all shift together, and every formula
  that pointed at them follows. Then this adds the new columns' headings, dropdowns and colors,
  and rewrites Ind / Total / Race #1–4 so they count exhibition swims too.

  LockService makes sure only one run does this: if the nightly update and roll call both open
  an old tab at the same moment, the second waits, then sees it's already done.
  meet: the tab's meet (leave it out for the template).
*/
function ensureMeetLayout_(sh, meet) {
  const isOld = () => String(sh.getRange(GRID_TOP - 1, 11).getValue()).trim() === 'Swimmer'; // list still at K
  if (!isOld()) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (!isOld()) return;
    sh.insertColumnsAfter(ENTRY_COLUMN + 3, 4);
    sh.getRange(1, EXH_COLUMN, sh.getMaxRows(), 4).clearFormat().clearDataValidations(); // new columns copy column I's look: start clean
    formatExhibitionColumns_(sh);
    if (!meet) return; // the template: no swimmers or dropdowns
    writeGoingLists_(sh);
    setGridDropdowns_(sh);
    setMeetColors_(sh);
    writeMeetHeader_(sh, meet);
    const names = sh.getRange(LIST_TOP, LIST_COLUMN, LIST_BOTTOM - LIST_TOP + 1, 1).getValues();
    const rows = names.reduce((last, r, i) => (String(r[0]).trim() ? i + 1 : last), 0);
    if (rows) writeCountFormulas_(sh, LIST_TOP, rows);
  } finally {
    lock.releaseLock();
  }
}

// Moves every meet tab (and the template) to the current layout. Runs with the nightly update
// and Meets → Make or update next meet's tab; each tab already moved costs one quick check.
function upgradeMeetTabs_(meets) {
  const ss = SpreadsheetApp.getActive();
  const template = ss.getSheetByName(MEET_TEMPLATE_SHEET);
  if (template) ensureMeetLayout_(template);
  meets.forEach(meet => {
    const sh = ss.getSheetByName(meet.name);
    if (sh) ensureMeetLayout_(sh, meet);
  });
}
