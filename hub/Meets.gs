/*
  Meets: the two season-long Google Forms, kept up to date every night.

    Availability form (swimmers)   Swimmer · Meet · Can you swim? · notes · 1st/2nd event choice
    Sign-out form (parents)        Swimmer(s) · Meet(s) · who consents · released to · when · acknowledgement

  Both forms save their answers into tabs of this Sheet ("Availability answers", "Sign-out
  answers"). You never copy or rename a form: the meet is a question, and every night the
  hub updates each form's lists:
    - Swimmer lists: every Active swimmer on the Roster, as "Last, First"
    - Availability's Meet list: meets still taking answers (until two days before)
    - Sign-out's Meet list: meets away from the WARF, until meet day

  Where the meet details come from: the website's meet file (kettlerunswim.org/assets/meets/…).
  The website's build (scripts/data.mjs) works out each meet's name ("Meet #3"), its label in
  the forms, its availability deadline and whether it needs sign-outs. The hub reads those
  instead of working them out again, so the website's links and the forms always match.
  Change a meet in the repo, push, and the forms follow that night (or use Meets → Update forms now).

  New Apps Script ideas used here:
    FormApp       makes and edits Google Forms from code (the same as clicking in the Forms editor)
    UrlFetchApp   downloads a web address (the website's meet file)
    a "trigger"   tells Google to run a function on a schedule: here nightlyMeets(), around
                  12–1 AM every night. If a nightly run fails, Google emails you the error.
*/

/***** SETTINGS *****/
const SITE = 'https://kettlerunswim.org';
const TIME_ZONE = 'America/New_York'; // "today" for deadlines, whatever the project's setting says

const AVAILABILITY_ANSWERS_SHEET = 'Availability answers';
const SIGN_OUT_ANSWERS_SHEET = 'Sign-out answers';

// The choices for "1st choice" and "2nd choice" (same names as the entries tab).
const INDIVIDUAL_EVENTS = ['200 Free', '200 IM', '50 Free', '100 Fly', '100 Free', '500 Free', '100 Back', '100 Breast'];

// Question titles. The answer tabs use these as column headers, and the hub finds answers by
// them, so if you reword one here, make the same change in the form (or make new forms).
const Q = {
  swimmer: 'Swimmer',
  meet: 'Meet',
  canSwim: 'Can you swim at this meet?',
  notes: 'Anything Coach should know?',
  first: '1st choice event',
  second: '2nd choice event',
  swimmers: 'Swimmer(s)',
  meets: 'Meet(s)',
  consent: 'Parent/guardian giving consent (first & last name)',
  releasedTo: 'Released to (first & last name)',
  when: 'When will they leave?',
  signOutNotes: 'Notes',
  acknowledge: 'I acknowledge that I understand and consent to my athlete being released from the KRHS Swim Team into the care of the person named above.'
};
const LEAVE_AFTER = 'After the meet';
const LEAVE_EARLY = 'Before the meet ends (say when in Notes)';

// The forms' IDs are kept in Script Properties (set by Set up season), not in this public code.
const FORMS_PROPERTY = 'MEET_FORMS';


/***** SET UP SEASON (once a year) *****/

/*
  Makes both forms, links their answers to this Sheet, fills their lists, and turns on the
  nightly update. Last season's forms are left alone (they just stop being updated), and
  their answer tabs are renamed with "(old)" so nothing is lost.
  At the end it shows the text for the website's src/assets/data/forms.json.
*/
function setupSeason() {
  const ui = SpreadsheetApp.getUi();
  if (getMeetForms_()) {
    const answer = ui.alert('Make new forms for a new season?',
      'This season already has forms. New forms get new links, so only do this once a year. ' +
      'The old forms and their answers are kept.', ui.ButtonSet.OK_CANCEL);
    if (answer !== ui.Button.OK) return;
  }
  setupRoster_(); // makes sure the Roster has its Team column

  const ss = SpreadsheetApp.getActive();
  const availability = makeAvailabilityForm_(ss);
  const signOut = makeSignOutForm_(ss);
  PropertiesService.getScriptProperties().setProperty(FORMS_PROPERTY, JSON.stringify({ availability, signOut }));

  syncForms_();
  installNightly_();
  showFormsJson();
}

function makeAvailabilityForm_(ss) {
  const form = FormApp.create('KR Swim · Meet Availability');
  form.setDescription(
    'One form for the whole season. Pick your name and the meet, then tell Coach if you can swim.\n' +
    'Answers for a meet close two days before it. Plans changed? Fill it in again: your newest answer counts.');
  baseSettings_(form, 'Thanks! Coach has your answer. Plans change? Just fill it in again.');

  const swimmer = form.addListItem().setTitle(Q.swimmer).setRequired(true);
  const meet = form.addListItem().setTitle(Q.meet).setRequired(true);
  const canSwim = form.addMultipleChoiceItem().setTitle(Q.canSwim).setRequired(true);
  form.addParagraphTextItem().setTitle(Q.notes).setHelpText('Optional: leaving early, arriving late, sick, injured…');
  const requests = form.addPageBreakItem().setTitle('Event requests')
    .setHelpText('Optional. Coach makes the final lineup, but tries to give everyone their requests.');
  form.addListItem().setTitle(Q.first).setChoiceValues(INDIVIDUAL_EVENTS);
  form.addListItem().setTitle(Q.second).setChoiceValues(INDIVIDUAL_EVENTS);
  // Yes → the event requests page. No → done.
  canSwim.setChoices([canSwim.createChoice('Yes', requests), canSwim.createChoice('No', FormApp.PageNavigationType.SUBMIT)]);

  linkAnswers_(form, ss, AVAILABILITY_ANSWERS_SHEET);
  return { id: form.getId(), swimmerItem: swimmer.getId(), meetItem: meet.getId() };
}

function makeSignOutForm_(ss) {
  const form = FormApp.create('KR Swim · Athlete Sign-out');
  form.setDescription(
    'For meets away from the WARF, when your swimmer will leave with you (or another adult you name) ' +
    'instead of riding the bus home. One form covers the whole season: check every swimmer and every ' +
    'meet this applies to. Plans changed? Fill it in again, or tell Coach.');
  baseSettings_(form, 'Thanks! Coach will see this on the roll call for the trip home.');
  form.setCollectEmail(true);

  const swimmers = form.addCheckboxItem().setTitle(Q.swimmers).setHelpText('Siblings: check each one.').setRequired(true);
  const meets = form.addCheckboxItem().setTitle(Q.meets).setRequired(true);
  form.addTextItem().setTitle(Q.consent).setRequired(true);
  form.addTextItem().setTitle(Q.releasedTo).setHelpText('The adult your swimmer will leave with.').setRequired(true);
  form.addMultipleChoiceItem().setTitle(Q.when).setChoiceValues([LEAVE_AFTER, LEAVE_EARLY]).setRequired(true);
  form.addParagraphTextItem().setTitle(Q.signOutNotes);
  form.addCheckboxItem().setTitle(Q.acknowledge).setChoiceValues(['Yes']).setRequired(true);

  linkAnswers_(form, ss, SIGN_OUT_ANSWERS_SHEET);
  return { id: form.getId(), swimmerItem: swimmers.getId(), meetItem: meets.getId() };
}

// Settings both forms share: anyone with the link can answer (no Google sign-in), one page at a time.
function baseSettings_(form, thanks) {
  form.setRequireLogin(false)          // families outside kettlerunswim.org can answer
    .setShowLinkToRespondAgain(true)   // "Submit another response" on the thank-you page
    .setConfirmationMessage(thanks);
  if (typeof form.setPublished === 'function') form.setPublished(true); // newer Forms start unpublished
}

// Sends the form's answers to a tab in this Sheet and names the tab.
function linkAnswers_(form, ss, tabName) {
  const old = ss.getSheetByName(tabName);
  if (old) old.setName(`${tabName} (old ${Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd')})`);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  SpreadsheetApp.flush();
  const tab = ss.getSheets().find(sh => (sh.getFormUrl() || '').includes(form.getId()));
  if (tab) tab.setName(tabName);
}

// Turns on nightlyMeets() around 12–1 AM. Running it again never makes a second copy.
function installNightly_() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'nightlyMeets')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('nightlyMeets').timeBased().everyDays(1).atHour(0).nearMinute(15).inTimezone(TIME_ZONE).create();
}

// Meets → Show website links: the text for src/assets/data/forms.json (also shown after Set up season).
function showFormsJson() {
  const forms = getMeetForms_();
  if (!forms) throw new Error('No forms yet. Use KR Hub → Meets → Set up season first.');
  const json = JSON.stringify({ availability: websiteForm_(forms.availability), signOut: websiteForm_(forms.signOut) }, null, 2);
  const html = HtmlService.createHtmlOutput(
    '<p style="font:13px sans-serif">Put this in the repo as <b>src/assets/data/forms.json</b>, then push. ' +
    'The website\'s Availability and Sign-out links appear once it\'s live.</p>' +
    `<textarea style="width:100%;height:170px;font:12px monospace" readonly onclick="this.select()">${json}</textarea>`
  ).setWidth(560).setHeight(260);
  SpreadsheetApp.getUi().showModalDialog(html, 'Website form links');
}

/*
  A prefilled link looks like …/viewform?usp=pp_url&entry.123456=Meet%20%231…
  "entry.123456" is the Meet question's hidden name. Forms only shows it inside a prefilled
  link, so this makes one (with the first meet in the list) and reads the name out of it.
*/
function websiteForm_(saved) {
  const form = FormApp.openById(saved.id);
  const item = form.getItemById(saved.meetItem);
  const isCheckbox = item.getType() === FormApp.ItemType.CHECKBOX;
  const question = isCheckbox ? item.asCheckboxItem() : item.asListItem();
  const choice = question.getChoices()[0];
  if (!choice) throw new Error(`"${form.getTitle()}" has no meets in its list right now, so its link can't be read. Try again when a meet is open.`);
  const value = choice.getValue();
  const prefilled = form.createResponse()
    .withItemResponse(isCheckbox ? question.createResponse([value]) : question.createResponse(value))
    .toPrefilledUrl();
  const field = (prefilled.match(/(entry\.\d+)=/) || [])[1];
  return { url: form.getPublishedUrl().replace(/\?.*$/, ''), meetField: field };
}

function getMeetForms_() {
  const saved = PropertiesService.getScriptProperties().getProperty(FORMS_PROPERTY);
  return saved ? JSON.parse(saved) : null;
}


/***** EVERY NIGHT *****/

// Run by the trigger around 12–1 AM. Also safe to run any time.
function nightlyMeets() {
  syncForms_();
}

// Meets → Update forms now (after adding a swimmer, or changing a meet).
function updateFormsNow() {
  const summary = syncForms_();
  SpreadsheetApp.getUi().alert('Forms updated', summary, SpreadsheetApp.getUi().ButtonSet.OK);
}

// Puts today's swimmers and open meets into both forms. Returns a short summary.
function syncForms_() {
  const forms = getMeetForms_();
  if (!forms) throw new Error('No forms yet. Use KR Hub → Meets → Set up season first.');
  const today = todayISO_();
  const meets = fetchMeets_().filter(m => !m.status); // canceled/postponed meets never appear
  const swimmers = rosterNames_();

  const availabilityMeets = meets.filter(m => today <= m.availabilityCloses).map(m => m.formLabel);
  const signOutMeets = meets.filter(m => m.signOut && today <= m.date).map(m => m.formLabel);

  fillForm_(forms.availability, swimmers, availabilityMeets,
    'No meets are taking availability right now. Check the meet schedule at kettlerunswim.org.');
  fillForm_(forms.signOut, swimmers, signOutMeets,
    'No away meets are coming up right now. Check the meet schedule at kettlerunswim.org.');

  return `${swimmers.length} swimmers.\n` +
    `Availability open for: ${availabilityMeets.join('; ') || 'no meets'}.\n` +
    `Sign-out open for: ${signOutMeets.join('; ') || 'no meets'}.`;
}

// Sets one form's swimmer and meet lists. With no meets to offer, the form says it's closed.
function fillForm_(saved, swimmers, meetLabels, closedMessage) {
  const form = FormApp.openById(saved.id);
  setChoices_(form.getItemById(saved.swimmerItem), swimmers);
  if (!meetLabels.length) {
    form.setAcceptingResponses(false).setCustomClosedFormMessage(closedMessage);
    return;
  }
  setChoices_(form.getItemById(saved.meetItem), meetLabels);
  form.setAcceptingResponses(true);
}

function setChoices_(item, values) {
  if (!values.length) return; // a list can't be empty; leave it as it was
  if (item.getType() === FormApp.ItemType.CHECKBOX) item.asCheckboxItem().setChoiceValues(values);
  else item.asListItem().setChoiceValues(values);
}

// Active swimmers as "Allen, Mckenzie", sorted by last name (the same as the entries and Team Manager).
function rosterNames_() {
  return readRoster_()
    .filter(c => c.active && c.first && c.lastName)
    .map(c => `${c.lastName}, ${c.first}`)
    .sort((a, b) => a.localeCompare(b));
}

// The newest season's meets from the website, with the build's form details on each meet.
function fetchMeets_() {
  const get = path => JSON.parse(UrlFetchApp.fetch(`${SITE}/assets/meets/${path}`).getContentText());
  const index = get('meets-index.json');
  const meets = get(index.seasons[0].file).meets || [];
  if (meets.length && !meets[0].formLabel) {
    throw new Error('The website\'s meet file has no form details yet. Push the latest site code (scripts/data.mjs) first.');
  }
  return meets;
}

function todayISO_() {
  return Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
}
