/*
  The Roster tab: one row per swimmer, in the same order as the paper contact form so you can
  type straight across. Every part of the hub reads swimmers from here (emails now, meets next).

  Columns are found by their header name, so you can move columns around or add your own
  (fees paid, cap, jacket…). Add new ones at the far RIGHT, though: the parent Directory's
  formula counts columns from the left. Don't rename the columns listed below.
*/

/***** SETTINGS *****/
const ROSTER_SHEET = 'Roster';
const OLD_ROSTER_SHEET = 'Contacts'; // the tab's name before the hub; Set up tabs renames it

const ROSTER_COLUMNS = [
  'Swimmer First', 'MI', 'Swimmer Last', 'Grade', 'Birthdate', 'T-Shirt',
  'Address', 'Allergies/Medical', 'Club & Coach', 'Other Activities',
  'Best Email', 'Best Phone',
  'Parent 1 Name', 'Parent 1 Phone', 'Parent 1 Email',
  'Parent 2 Name', 'Parent 2 Phone', 'Parent 2 Email',
  'Photos OK', 'Swimmer Email', 'Groups', 'Active',
  'Physical', 'Acknowledgement', 'Concussion', 'Contact Form', 'Notes',
  'Team' // Boys or Girls: splits the meet entries. Added later, so it sits at the end.
];

// The hub stops with a message if any of these are missing.
const REQUIRED_COLUMNS = ['Swimmer First', 'Swimmer Last', 'Active'];

// Every parent address comes from these columns (whichever exist), duplicates removed.
// "Parent Emails" is the older one-cell layout (a comma list), still read so old rows work.
const PARENT_EMAIL_COLUMNS = ['Best Email', 'Parent 1 Email', 'Parent 2 Email', 'Parent Emails'];

// The four required forms. A swimmer with any of these unchecked is put in the "missing forms" group.
const FORM_COLUMNS = ['Physical', 'Acknowledgement', 'Concussion', 'Contact Form'];

// Groups added automatically from the Roster, so they appear as buttons without typing them in Groups.
const MISSING_FORMS_GROUP = 'missing forms'; // any form box unchecked
const SENIORS_GROUP = 'seniors';             // Grade is 12

// Put "staff" in a row's Groups (you, assistant coaches, the AD) to keep getting team emails
// without being treated as a swimmer: staff never appear in the meet forms or meet tabs, and
// never get the automatic groups above (or "no answer").
const STAFF_GROUP = 'staff';


/***** SETTING UP THE TAB *****/

/*
  Lays out the Roster tab.
  - An old "Contacts" tab is renamed to Roster first (same tab, same rows, nothing copied).
  - Nothing typed in yet: writes every column in form order, from scratch.
  - Swimmers already in it: leaves everything where it is and adds any missing columns on the right.
  Then adds the typing helpers, using Sheets' "data validation" (the same thing as
  Data → Data validation in the menu): dropdowns, checkboxes, date cells, and a red corner
  warning on anything in an email column that isn't an email address.
*/
function setupRoster_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(ROSTER_SHEET);
  if (!sh) {
    sh = ss.getSheetByName(OLD_ROSTER_SHEET);
    if (sh) sh.setName(ROSTER_SHEET);
    else sh = ss.insertSheet(ROSTER_SHEET);
  }

  const fresh = !hasSwimmers_(sh);
  let added;

  if (fresh) {
    sh.clear();
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();
    added = ROSTER_COLUMNS;
    ensureSize_(sh, 1, added.length);
    sh.getRange(1, 1, 1, added.length).setValues([added]);
    sh.setFrozenColumns(3); // keeps the swimmer's name in view while you scroll right
  } else {
    const have = headerRow_(sh);
    added = ROSTER_COLUMNS.filter(h => !have.includes(h));
    if (added.length) {
      const start = sh.getLastColumn() + 1;
      ensureSize_(sh, 1, start + added.length - 1);
      sh.getRange(1, start, 1, added.length).setValues([added]);
    }
  }
  sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
  sh.setFrozenRows(1);

  const rows = Math.max(200, sh.getLastRow() + 50); // room to keep typing
  ensureSize_(sh, rows + 1, 1);
  const header = headerRow_(sh);
  const column = h => sh.getRange(2, header.indexOf(h) + 1, rows, 1);
  const rule = () => SpreadsheetApp.newDataValidation();

  const WIDTHS = {
    'Swimmer First': 110, 'MI': 40, 'Swimmer Last': 120, 'Grade': 60, 'Birthdate': 95, 'T-Shirt': 70,
    'Address': 240, 'Allergies/Medical': 200, 'Club & Coach': 170, 'Other Activities': 170,
    'Best Email': 220, 'Best Phone': 115, 'Parent 1 Name': 140, 'Parent 1 Phone': 115, 'Parent 1 Email': 220,
    'Parent 2 Name': 140, 'Parent 2 Phone': 115, 'Parent 2 Email': 220, 'Photos OK': 85,
    'Swimmer Email': 220, 'Groups': 170, 'Active': 60, 'Physical': 75, 'Acknowledgement': 120,
    'Concussion': 90, 'Contact Form': 100, 'Notes': 240, 'Team': 70
  };
  header.forEach((h, i) => { if (WIDTHS[h]) sh.setColumnWidth(i + 1, WIDTHS[h]); });

  // Dropdowns. "setAllowInvalid(false)" refuses anything else; "true" accepts it with a warning.
  column('Grade').setDataValidation(rule().requireValueInList(['9', '10', '11', '12']).setAllowInvalid(false).build());
  column('T-Shirt').setDataValidation(rule().requireValueInList(['YS', 'YM', 'YL', 'XS', 'S', 'M', 'L', 'XL', 'XXL']).setAllowInvalid(true).build());
  column('Team').setDataValidation(rule().requireValueInList(['Boys', 'Girls']).setAllowInvalid(false).build());
  column('Photos OK').setDataValidation(rule().requireValueInList(['Yes', 'No']).setAllowInvalid(false)
    .setHelpText('The form asks "Do you OBJECT to photos?" If they checked Yes, put No here.').build());

  // Dates and phone numbers. "@" means plain text, so phones stay exactly as you type them.
  column('Birthdate').setNumberFormat('mm/dd/yyyy')
    .setDataValidation(rule().requireDate().setAllowInvalid(true).setHelpText('Type it like 3/14/2010.').build());
  ['Best Phone', 'Parent 1 Phone', 'Parent 2 Phone'].forEach(h => column(h).setNumberFormat('@'));

  // One address per email cell, flagged if it's not an email (a typo, or two addresses in one cell).
  ['Best Email', 'Parent 1 Email', 'Parent 2 Email', 'Swimmer Email'].forEach(h =>
    column(h).setDataValidation(rule().requireTextIsEmail().setAllowInvalid(true)
      .setHelpText('Not an email address. Check for a typo; one address per cell.').build()));

  // Checkboxes, only on columns that were just made (so nothing you've already ticked changes).
  ['Active', ...FORM_COLUMNS].filter(h => added.includes(h)).forEach(h => column(h).insertCheckboxes());
  if (added.includes('Active')) column('Active').check(); // new swimmers start as "gets emails"
}

// True if any row below the header has something typed in it (checkboxes alone don't count).
function hasSwimmers_(sh) {
  if (sh.getLastRow() < 2) return false;
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues()
    .some(r => r.some(v => v !== '' && typeof v !== 'boolean'));
}


/***** READING THE ROSTER *****/

// Reads the Roster tab into a list of rows:
//   { row, swimmer ("Mckenzie Allen"), first, lastName, team ("Boys"/"Girls"/""), swimmerEmail, parents, groups, staff, active }
function readRoster_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(ROSTER_SHEET);
  if (!sh) throw new Error('No "Roster" tab yet. In the Sheet, use KR Hub → Set up tabs (it renames the old Contacts tab).');

  const data = sh.getDataRange().getValues();
  const header = data.shift().map(h => String(h).trim());
  REQUIRED_COLUMNS.forEach(h => {
    if (!header.includes(h)) throw new Error(`The Roster tab is missing the "${h}" column.`);
  });
  if (!PARENT_EMAIL_COLUMNS.some(h => header.includes(h))) {
    throw new Error('The Roster tab has no parent email columns. Use KR Hub → Set up tabs to add them.');
  }
  const trackingForms = FORM_COLUMNS.some(h => header.includes(h));

  const rows = data.map((r, i) => {
    // get('Grade') = this row's value in the Grade column, or '' if there's no such column.
    const get = h => (header.includes(h) ? r[header.indexOf(h)] : '');
    const first = String(get('Swimmer First')).trim();
    const last = String(get('Swimmer Last')).trim();
    const swimmer = `${first} ${last}`.trim();
    const groups = splitList_(get('Groups'));
    const staff = groups.some(g => g.toLowerCase() === STAFF_GROUP);

    // Staff rows (you, coaches, the AD) get emails but no automatic reminder groups.
    if (swimmer && !staff) {
      if (parseInt(get('Grade'), 10) === 12) groups.push(SENIORS_GROUP);
      if (trackingForms && FORM_COLUMNS.some(h => header.includes(h) && !isChecked_(get(h)))) {
        groups.push(MISSING_FORMS_GROUP);
      }
    }

    return {
      row: i + 2,
      swimmer,
      first,
      lastName: last,
      team: String(get('Team')).trim(),
      swimmerEmail: String(get('Swimmer Email')).trim().toLowerCase(),
      parents: [...new Set(PARENT_EMAIL_COLUMNS.flatMap(h => splitList_(get(h))).map(e => e.toLowerCase()))],
      groups,
      staff,
      active: isChecked_(get('Active'))
    };
  }).filter(c => c.swimmer || c.swimmerEmail || c.parents.length); // skip empty rows

  addNoAnswerGroup_(rows); // Meets.gs: "no answer: Meet #2" for swimmers who haven't answered yet
  return rows;
}
