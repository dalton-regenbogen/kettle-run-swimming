// The meet forms: Availability (swimmers), Sign-out (parents, away meets) and Volunteer (parents).
// Used by the Meet Schedule page (a card above the schedule) and the home page (inside "Next meet"),
// so both pages load this file before their own script. (Plain <script> files share their
// functions: anything defined here can be used by a script loaded after it.)
//
// When each link shows (the dates are worked out by the build in scripts/data.mjs, so the
// website and the KR Swim Hub always agree):
//   Availability  until meet.availabilityCloses (two days before the meet)
//   Sign-out      only for meets away from the WARF (meet.signOut)
//   Volunteer     when the meet has a SignUpGenius link (meet.volunteers; "" = link coming soon)
// None show for a canceled or postponed meet.
//
// Only one meet's forms show at a time: the next meet after today (see formsMeet below).
//
// Every meet has its own forms (made by the KR Swim Hub), listed by meet date in
// assets/data/forms.json: { "2026-12-04": { "availability": "https://…", "signOut": "https://…" } }.

let meetForms = {};

// Reads forms.json once. If it can't be read, the pages simply show no form links.
async function loadMeetForms() {
  try {
    const response = await fetch("./assets/data/forms.json");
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

// "2026-12-02" → "Dec 2"
function shortDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// The meet the forms are for right now: the first meet still to come AFTER today. On a meet's
// own day the forms move on to the next meet, so there's only ever one meet to pick from.
const formsMeet = (meets, today) => meets.find((meet) => !meet.status && meet.date > today) ?? null;

// That meet's forms, or null when none are open:
//   { meet, availability, signOut, volunteers } — each a link, null, or "" (volunteers: link coming soon)
function openForms(meet, today) {
  if (!meet) return null;
  const forms = meetForms[meet.date] ?? {};
  const open = {
    meet,
    availability: forms.availability && today <= meet.availabilityCloses ? forms.availability : null,
    signOut: forms.signOut && meet.signOut ? forms.signOut : null,
    volunteers: meet.volunteers ?? null,
  };
  return open.availability || open.signOut || open.volunteers !== null ? open : null;
}

// The forms as bordered rows (side by side from tablets up): the form's name over who it's for.
// The whole row opens the form in a new tab. A volunteers placeholder ("") shows grayed out.
function formChoices(open) {
  const list = make("div", "grid gap-2 sm:grid-flow-col sm:auto-cols-fr");
  const choice = (text, href, who) => {
    const row = make(href ? "a" : "div", `block rounded-lg border border-line px-3 py-2${href ? " hover:border-accent" : ""}`);
    if (href) {
      row.href = href;
      row.target = "_blank";
      row.rel = "noopener";
    }
    row.append(make("span", `block text-[12px] font-semibold md:text-[13px] ${href ? "text-accent" : "text-fg-subtle"}`, text), make("span", "type-small block text-fg-subtle", who));
    return row;
  };
  if (open.availability) list.append(choice("Availability", open.availability, `Swimmers, due ${shortDate(open.meet.availabilityCloses)}`));
  if (open.signOut) list.append(choice("Sign-out", open.signOut, "Parents, if riding home with you"));
  if (open.volunteers) list.append(choice("Volunteer", open.volunteers, "Parents, SignUpGenius"));
  else if (open.volunteers === "") list.append(choice("Volunteer", null, "Parents, link coming soon"));
  return list;
}

// Meet Schedule: one card above the schedule with the forms for the meet coming up.
// Returns null when that meet has no forms open (the page then shows just the schedule).
function meetFormsCard(meets, today) {
  const open = openForms(formsMeet(meets, today), today);
  if (!open) return null;

  const card = make("section", "overflow-hidden rounded-2xl border border-line bg-surface shadow-sm");
  card.setAttribute("aria-labelledby", "forms-heading");
  const header = make("div", "flex items-center gap-3 border-b border-line px-4 py-4 md:px-5");
  const bar = make("div", "h-9 w-1.5 shrink-0 rounded-full bg-accent");
  bar.setAttribute("aria-hidden", "true");
  const text = make("div");
  const heading = make("h2", "type-section", `${open.meet.name} forms`);
  heading.id = "forms-heading";
  text.append(heading, make("p", "type-small text-fg-muted", `${open.meet.day}, ${open.meet.type} at ${open.meet.locationFull}`));
  header.append(bar, text);

  const body = make("div", "p-4 md:p-5");
  body.append(
    make("p", "type-small mb-3 text-fg-muted", "Swimmers: tell Coach if you can swim and which events you'd like. Parents: sign out your swimmer if they're riding home with you."),
    formChoices(open),
  );
  card.append(header, body);
  return card;
}
