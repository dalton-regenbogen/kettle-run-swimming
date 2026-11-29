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
// So in a busy week the card can read "Availability for Meet #2" and "Sign-out for Meet #1".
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

// The card, or null when no form is open (the page then shows just the schedule).
function meetFormsCard(meets, today) {
  const rows = [];
  for (const answering of availabilityMeets(meets, today)) {
    const availability = meetForms[answering.date]?.availability;
    if (availability) rows.push(formRow(`Availability for ${answering.name}`, availability, `Swimmers, due ${shortDate(answering.availabilityCloses)}`));
  }

  const next = nextMeet(meets, today);
  const signOut = next?.signOut && meetForms[next.date]?.signOut;
  if (signOut) rows.push(formRow(`Sign-out for ${next.name}`, signOut, "Parents, if riding home with you"));
  if (next?.volunteers) rows.push(formRow(`Volunteer at ${next.name}`, next.volunteers, "Parents, SignUpGenius"));
  else if (next?.volunteers === "") rows.push(formRow(`Volunteer at ${next.name}`, null, "Parents, link coming soon"));
  if (!rows.length) return null;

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

  const list = make("div", "grid gap-2 p-4 sm:grid-flow-col sm:auto-cols-fr md:p-5");
  list.append(...rows);
  card.append(header, list);
  return card;
}
