// The "Meet forms" card at the top of the Meet Schedule page: Availability (swimmers),
// Sign-out (parents, meets away from the WARF) and Volunteer (parents, SignUpGenius).
// The page loads this file before js/meets.js, which calls meetFormsCard(). (Plain <script>
// files share their functions: anything defined here can be used by a script loaded after it.)
//
// Each form shows for one meet at a time, and each row says which meet it's for:
//   Availability  the meet currently taking answers: from meet.availabilityOpens through
//                 meet.availabilityCloses. When one meet's availability closes at midnight, the
//                 next meet's opens, so normally one is open at a time. (Both dates can be set by
//                 hand in the meet file; if two meets are open at once, both rows show.)
//   Sign-out      the next meet still to come (through its meet day), if it's away from the WARF
//   Volunteer     that same next meet, when it has a SignUpGenius link ("" = link coming soon)
// The card groups them by meet: a row per meet, its forms beside it. In a busy week that's two
// rows (Meet #1 with its sign-out and volunteers, Meet #2 with its availability); otherwise one.
// The dates are worked out by the build (scripts/data.mjs), so the website and the KR Swim Hub
// always agree. Canceled and postponed meets never show.
//
// Every meet has its own forms (made by the KR Swim Hub), listed by meet date in
// assets/data/forms.json: { "2026-12-04": { "availability": "https://…", "signOut": "https://…" } }.

let meetForms = {};

// Reads forms.json once. If it can't be read, the page simply shows no form links.
async function loadMeetForms() {
  try {
    const response = await fetch("./assets/data/forms.json", { cache: "no-cache" }); // "no-cache": ask the server if the file changed before using a saved copy, so an update shows right away
    if (response.ok) meetForms = await response.json();
  } catch (error) {
    console.error("Could not load forms.json:", error);
  }
}

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// "2026-12-02" → "Wed, Dec 2"
function shortDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

// The meets taking availability today (normally one; two only if a meet's "availabilityOpens" in
// the meet file opens it before the one before has closed), and the next meet still to come.
const availabilityMeets = (meets, today) =>
  meets.filter((meet) => !meet.status && (!meet.availabilityOpens || meet.availabilityOpens <= today) && today <= meet.availabilityCloses);
const nextMeet = (meets, today) => meets.find((meet) => !meet.status && meet.date >= today) ?? null;

// One form as a bordered row: what it is (over) who it's for. The whole row opens the form in a
// new tab. Without a link (volunteers: link coming soon) it's grayed out and doesn't open anything.
function formRow(text, href, who) {
  const row = make(href ? "a" : "div", `block rounded-lg border border-line px-3 py-2${href ? " hover:border-accent" : ""}`);
  if (href) {
    row.href = href;
    row.target = "_blank";
    row.rel = "noopener";
  }
  row.append(make("span", `block text-[12px] font-semibold md:text-[13px] ${href ? "text-accent" : "text-fg-subtle"}`, text), make("span", "type-small block text-fg-subtle", who));
  return row;
}

// Every open form as data: { kind, meet, href (null = link coming soon), title, who }.
function openFormsList(meets, today) {
  const forms = [];
  for (const meet of availabilityMeets(meets, today)) {
    const href = meetForms[meet.date]?.availability;
    if (href) forms.push({ kind: "availability", meet, href, title: "Availability", who: `Swimmers, due ${shortDate(meet.availabilityCloses)}` });
  }
  const next = nextMeet(meets, today);
  const signOut = next?.signOut && meetForms[next.date]?.signOut;
  if (signOut) forms.push({ kind: "signOut", meet: next, href: signOut, title: "Sign-out", who: "Parents, if riding home with you" });
  if (next?.volunteers !== undefined && next?.volunteers !== null) {
    forms.push({ kind: "volunteers", meet: next, href: next.volunteers || null, title: "Volunteer", who: next.volunteers ? "Parents, SignUpGenius" : "Parents, link coming soon" });
  }
  return forms;
}

// A meet's label: "Meet #1" over "Fri, Dec 4".
function meetLabel(meet) {
  const label = make("div", "md:w-40 md:shrink-0");
  label.append(make("p", "text-[12px] font-semibold md:text-[13px]", meet.name), make("p", "type-small text-fg-subtle", meet.day));
  return label;
}

// A row with a label on the left (above, on phones) and form boxes beside it.
function labeledRow(label, boxes) {
  const row = make("div", "flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:gap-4 md:px-5");
  const grid = make("div", "grid flex-1 gap-2 sm:grid-cols-3");
  grid.append(...boxes);
  row.append(label, grid);
  return row;
}

// A row per meet: the meet on the left (above, on phones), its open forms beside it.
function formsByMeet(forms) {
  const wrap = make("div", "divide-y divide-line");
  const byMeet = new Map();
  for (const form of forms) {
    if (!byMeet.has(form.meet.date)) byMeet.set(form.meet.date, []);
    byMeet.get(form.meet.date).push(form);
  }
  // Soonest meet first (on Dec 3 that's Meet #1's sign-out, then Meet #2's availability).
  const groups = [...byMeet.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, group]) => group);
  for (const group of groups) {
    wrap.append(labeledRow(meetLabel(group[0].meet), group.map((f) => formRow(f.title, f.href, f.who))));
  }
  return wrap;
}

// The card, or null when no form is open (the page then shows just the schedule).
function meetFormsCard(meets, today) {
  const forms = openFormsList(meets, today);
  if (!forms.length) return null;

  const card = make("section", "overflow-hidden rounded-2xl border border-line bg-surface shadow-sm");
  card.setAttribute("aria-labelledby", "forms-heading");
  const header = make("div", "flex items-center gap-3 border-b border-line px-4 py-4 md:px-5");
  const bar = make("div", "h-9 w-1.5 shrink-0 rounded-full bg-accent");
  bar.setAttribute("aria-hidden", "true");
  const text = make("div");
  const heading = make("h2", "type-section", "Meet forms");
  heading.id = "forms-heading";
  text.append(heading, make("p", "type-small text-fg-muted", "Swimmers: tell Coach if you can swim and which events you'd like. Parents: sign out your swimmer if they're riding home with you."));
  header.append(bar, text);

  card.append(header, formsByMeet(forms));
  return card;
}
