// The meet forms: Availability (swimmers), Sign-out (parents, away meets) and Volunteer (parents).
// Used by the Meet Schedule page (a card above the schedule) and the home page (inside "Next meet"),
// so both pages load this file before their own script. (Plain <script> files share their
// functions: anything defined here can be used by a script loaded after it.)
//
// When each link shows (the dates are worked out by the build in scripts/data.mjs, so the
// website and the KR Swim Hub always agree):
//   Availability  until meet.availabilityCloses (two days before the meet)
//   Sign-out      until meet day, only for meets away from the WARF (meet.signOut)
//   Volunteer     until meet day, when the meet has a SignUpGenius link (meet.volunteers)
// None show for a canceled or postponed meet.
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

// One meet's open forms: { meet, availability, signOut, volunteers } (each a link or null),
// or null when the meet has none open right now.
function openForms(meet, today) {
  if (meet.status || meet.date < today) return null;
  const forms = meetForms[meet.date] ?? {};
  const open = {
    meet,
    availability: forms.availability && today <= meet.availabilityCloses ? forms.availability : null,
    signOut: forms.signOut && meet.signOut ? forms.signOut : null,
    volunteers: meet.volunteers ?? null,
  };
  return open.availability || open.signOut || open.volunteers ? open : null;
}

// A meet's forms as a stack of bordered rows: the form's name on the left (the whole row opens
// the form in a new tab), who it's for on the right.
function formChoices(open) {
  const list = make("div", "flex flex-col gap-2");
  const choice = (text, href, who) => {
    const row = make("a", "flex items-baseline justify-between gap-3 rounded-lg border border-line px-3 py-2 hover:border-accent");
    row.href = href;
    row.target = "_blank";
    row.rel = "noopener";
    row.append(make("span", "text-[12px] font-semibold text-accent md:text-[13px]", text), make("span", "type-small text-right text-fg-subtle", who));
    return row;
  };
  if (open.availability) list.append(choice("Availability", open.availability, `Swimmers · due ${shortDate(open.meet.availabilityCloses)}`));
  if (open.signOut) list.append(choice("Sign-out", open.signOut, "Parents · if riding home with you"));
  if (open.volunteers) list.append(choice("Volunteer", open.volunteers, "Parents · SignUpGenius"));
  return list;
}

// "Fri, Dec 4"
const meetDay = (meet) => meet.formLabel.split(" · ")[1];

// Meet Schedule: a card with the next two meets that have forms open, side by side on desktop.
// Returns null when no meet has forms open (the page then shows just the schedule).
function meetFormsCard(meets, today) {
  const items = meets.map((meet) => openForms(meet, today)).filter(Boolean).slice(0, 2);
  if (!items.length) return null;

  const card = make("section", "overflow-hidden rounded-2xl border border-line bg-surface shadow-sm");
  card.setAttribute("aria-labelledby", "forms-heading");
  const header = make("div", "flex items-center gap-3 border-b border-line px-4 py-4 md:px-5");
  const bar = make("div", "h-9 w-1.5 shrink-0 rounded-full bg-accent");
  bar.setAttribute("aria-hidden", "true");
  const text = make("div");
  const heading = make("h2", "type-section", "Meet forms: availability and sign-out");
  heading.id = "forms-heading";
  text.append(heading, make("p", "type-small text-fg-muted", "Swimmers: tell Coach if you can swim and which events you'd like. Parents: sign out your swimmer if they're riding home with you."));
  header.append(bar, text);

  const grid = make("div", `grid divide-y divide-line md:divide-y-0${items.length > 1 ? " md:grid-cols-2 md:divide-x" : ""}`);
  for (const open of items) {
    const box = make("div", "p-4 md:p-5");
    box.append(
      make("p", "type-label mb-1 font-semibold text-accent", open.meet.name),
      make("p", "text-[12px] font-medium md:text-[13px]", `${meetDay(open.meet)} · ${open.meet.type}`),
      make("p", "type-small mb-3 text-fg-subtle", open.meet.locationFull),
      formChoices(open),
    );
    grid.append(box);
  }
  card.append(header, grid);
  return card;
}
