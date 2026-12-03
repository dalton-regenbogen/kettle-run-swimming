/*
  Roll call: the bus check-off for meets away from the WARF, on your phone.
  The page is RollCall.html (open it from the hub's Roll call link, or kettlerunswim.org/roll-call).

  Who's on it: the swimmers marked Going = Yes on the meet's tab (your final say, not the raw form
  answers). Swimmers not marked going are in a folded list at the bottom, in case one shows up.

    Bus there   tap each swimmer as they get on. "Own ride" = got to the pool another way.
    Bus home    swimmers a parent signed out (the meet's Sign-out form) are listed apart, with
                who they're released to; tap "Left with them" when you hand them off. Everyone
                else should be on the bus. New sign-outs show up within half a minute.

  Where the check-offs are saved: two columns on the meet's tab, AB "Bus there" and AC "Bus home"
  (added the first time you open that meet's roll call), e.g. "On bus 5:02 PM", "Own ride",
  "Released 9:35 PM". So a second coach's phone sees the same list, and you keep a record.
  You can also type or clear them in the Sheet by hand; the page reads them back.

  New Apps Script ideas used here:
    LockService   makes two phones tapping at the same moment take turns, so no tap is lost
    CacheService  remembers the website's meet file for 10 minutes (the page asks every 30 seconds)
*/

const BUS_THERE_COLUMN = 28; // AB
const BUS_HOME_COLUMN = 29;  // AC
const BUS_HEADERS = ['Bus there', 'Bus home'];

// The page asks for this to link between the email editor and roll call.
function getHubUrl() {
  return ScriptApp.getService().getUrl();
}

/*
  Everything the roll call page shows, for one meet (date "2026-12-04"), or for the current
  away meet if no date is given. The current one stays current until 6 AM the next day, so a
  late bus home still finds it.
*/
function getRollCall(date) {
  const ss = SpreadsheetApp.getActive();
  const busMeets = cachedSeason_().meets.filter(m => !m.status && m.signOut);
  if (!busMeets.length) throw new Error('No meets away from the WARF on the schedule.');
  const sixHoursAgo = Utilities.formatDate(new Date(Date.now() - 6 * 3600 * 1000), TIME_ZONE, 'yyyy-MM-dd');
  const current = busMeets.find(m => m.date >= sixHoursAgo) || busMeets[busMeets.length - 1];
  const meet = (date && busMeets.find(m => m.date === date)) || current;

  const result = {
    meet: { date: meet.date, name: meet.name, line: `${meet.day}, ${meet.type} at ${meet.locationFull}` },
    // The meet picker: every away meet that has a tab, plus the current one.
    meets: busMeets.filter(m => m === current || m === meet || ss.getSheetByName(m.name))
      .map(m => ({ date: m.date, label: `${m.name}, ${m.day}` })),
    signOutUrl: signOutUrl_(meet),
    swimmers: [],
    noTab: false
  };

  const sh = ss.getSheetByName(meet.name);
  if (!sh) {
    result.noTab = true;
    return result;
  }
  ensureRollCallColumns_(sh);

  // Bus home starts showing once the meet has started.
  const now = Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd'T'HH:mm");
  result.mode = now >= `${meet.date}T${meet.startTime}` ? 'home' : 'there';

  const n = LIST_BOTTOM - LIST_TOP + 1;
  const list = sh.getRange(LIST_TOP, 11, n, 3).getValues();                    // K name, L team, M going
  const bus = sh.getRange(LIST_TOP, BUS_THERE_COLUMN, n, 2).getDisplayValues(); // AB, AC
  const signOuts = signOutsFor_(meet, list.map(r => String(r[0]).trim()).filter(Boolean));
  const phones = rosterPhones_();

  list.forEach((r, i) => {
    const name = String(r[0]).trim();
    if (!name) return;
    result.swimmers.push({
      name,
      team: String(r[1]).trim(),
      going: String(r[2]).trim() === 'Yes',
      there: busState_(bus[i][0]),
      thereText: bus[i][0],
      home: busState_(bus[i][1]),
      homeText: bus[i][1],
      signOut: signOuts.get(name) || null,
      phones: phones.get(name) || []
    });
  });
  result.swimmers.sort((a, b) => a.name.localeCompare(b.name));
  return result;
}

// Saves one tap. which: 'there' or 'home'. value: 'on', 'own' (there only), 'released' (home
// only) or '' to clear. at: when it was tapped (a tap made with no signal is saved later, with
// the time it was really made). Returns what was written in the cell.
function setRollCall(date, name, which, value, at) {
  const allowed = { there: ['on', 'own', ''], home: ['on', 'released', ''] };
  if (!allowed[which] || !allowed[which].includes(value)) throw new Error('Unknown roll call change.');
  const meet = cachedSeason_().meets.find(m => m.date === date);
  if (!meet) throw new Error('That meet is no longer on the schedule.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(meet.name);
    if (!sh) throw new Error(`There's no ${meet.name} tab.`);
    ensureRollCallColumns_(sh);
    const names = sh.getRange(LIST_TOP, 11, LIST_BOTTOM - LIST_TOP + 1, 1).getValues().map(r => String(r[0]).trim());
    const i = names.indexOf(name);
    if (i < 0) throw new Error(`${name} isn't on the ${meet.name} tab.`);
    const time = Utilities.formatDate(at ? new Date(at) : new Date(), TIME_ZONE, 'h:mm a');
    const text = { on: `On bus ${time}`, own: 'Own ride', released: `Released ${time}`, '': '' }[value];
    sh.getRange(LIST_TOP + i, which === 'there' ? BUS_THERE_COLUMN : BUS_HOME_COLUMN).setValue(text);
    return text;
  } finally {
    lock.releaseLock();
  }
}

// The roll call page's "Make the tab now" button (same as Meets → Make or update next meet's tab).
function makeRollCallTab(date) {
  const meet = cachedSeason_().meets.find(m => m.date === date);
  if (!meet) throw new Error('That meet is no longer on the schedule.');
  if (!SpreadsheetApp.getActive().getSheetByName(meet.name)) makeMeetTab_(meet);
  return getRollCall(date);
}

// "On bus 5:02 PM" → 'on', "Own ride" → 'own', "Released 9:35 PM" → 'released', else ''.
function busState_(text) {
  const t = String(text || '').trim().toLowerCase();
  if (t.startsWith('on')) return 'on';
  if (t.startsWith('own')) return 'own';
  if (t.startsWith('released')) return 'released';
  return '';
}

// Adds the "Bus there" and "Bus home" headings to a meet tab (once).
function ensureRollCallColumns_(sh) {
  ensureSize_(sh, LIST_BOTTOM, BUS_HOME_COLUMN); // a meet tab starts with 27 columns (to AA)
  const head = sh.getRange(LIST_TOP - 1, BUS_THERE_COLUMN, 1, 2);
  if (head.getValues()[0].join('|') === BUS_HEADERS.join('|')) return;
  head.setValues([BUS_HEADERS]).setBackground(GREEN).setFontColor('#ffffff').setFontWeight('bold');
  sh.setColumnWidth(BUS_THERE_COLUMN, 110).setColumnWidth(BUS_HOME_COLUMN, 120);
}

// Each swimmer's newest sign-out: "Allen, Mckenzie" → { releasedTo, by, at: "Thu 7:42 PM" }.
// A parent's answer lists every swimmer they checked, separated by ", ", so a name only counts
// when it's whole ("Ege, Jon" never matches "Ege, Jonathan").
function signOutsFor_(meet, names) {
  const found = new Map();
  const sh = meetAnswersTab_(meet, 'signOut');
  if (!sh || sh.getLastRow() < 2) return found;
  const data = sh.getDataRange().getValues();
  const header = data.shift().map(h => String(h).trim());
  const col = h => header.indexOf(h);
  data
    .filter(r => r[0])
    .sort((a, b) => new Date(a[0]) - new Date(b[0])) // oldest first, so the newest wins
    .forEach(r => {
      const checked = `, ${String(r[col(Q.swimmers)] || '')},`;
      names.forEach(name => {
        if (!checked.includes(`, ${name},`)) return;
        found.set(name, {
          releasedTo: String(r[col(Q.releasedTo)] || '').trim(),
          by: String(r[col(Q.consent)] || '').trim(),
          at: Utilities.formatDate(new Date(r[0]), TIME_ZONE, 'EEE h:mm a')
        });
      });
    });
  return found;
}

// Phone numbers to call about a swimmer: "Allen, Mckenzie" → [{ who: "Jane Allen", phone }].
// (The page is private: only you and anyone you share the hub with can open it.)
function rosterPhones_() {
  const phones = new Map();
  const sh = SpreadsheetApp.getActive().getSheetByName(ROSTER_SHEET);
  if (!sh) return phones;
  const data = sh.getDataRange().getValues();
  const header = data.shift().map(h => String(h).trim());
  const get = (r, h) => (header.includes(h) ? String(r[header.indexOf(h)]).trim() : '');
  data.forEach(r => {
    const first = get(r, 'Swimmer First'), last = get(r, 'Swimmer Last');
    if (!first || !last) return;
    const list = [];
    const add = (who, phone) => {
      const digits = phone.replace(/\D/g, '');
      if (digits.length >= 7 && !list.some(p => p.phone.replace(/\D/g, '') === digits)) list.push({ who, phone });
    };
    add(get(r, 'Parent 1 Name') || 'Parent 1', get(r, 'Parent 1 Phone'));
    add(get(r, 'Parent 2 Name') || 'Parent 2', get(r, 'Parent 2 Phone'));
    add('Best phone', get(r, 'Best Phone'));
    phones.set(`${last}, ${first}`, list);
  });
  return phones;
}

// The meet's Sign-out form link, so a parent at the pool can fill it in on your phone.
// Looking it up is slow, so it's remembered for 6 hours.
function signOutUrl_(meet) {
  const saved = (getMeetForms_()[meet.date] || {}).signOut;
  if (!saved) return '';
  const cache = CacheService.getScriptCache();
  const key = `signout-url-${saved.id}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const url = FormApp.openById(saved.id).getPublishedUrl();
    cache.put(key, url, 6 * 3600);
    return url;
  } catch (e) {
    return '';
  }
}

// The website's meet file, remembered for 10 minutes.
function cachedSeason_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('season');
  if (hit) return JSON.parse(hit);
  const season = fetchSeason_();
  try { cache.put('season', JSON.stringify(season), 600); } catch (e) {} // too big to remember: fine
  return season;
}
