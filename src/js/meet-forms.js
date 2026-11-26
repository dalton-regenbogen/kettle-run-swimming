// The team links under each upcoming meet: Availability, Sign-out, Volunteer.
// Used by the Meet Schedule page (meets.js) and the home page's "Next meet" (home.js), so the
// pages load this file before those two. (Plain <script> files share their functions: anything
// defined here can be used by a script loaded after it.)
//
// When each link shows (the dates are worked out by the build in scripts/data.mjs, so the
// website and the KR Swim Hub always agree):
//   Availability  until meet.availabilityCloses (two days before the meet)
//   Sign-out      until meet day, only for meets away from the WARF (meet.signOut)
//   Volunteer     until meet day, when the meet has a SignUpGenius link (meet.volunteers)
// None show for a canceled or postponed meet.
//
// The form links are "prefilled": the address carries the meet's name, so Google Forms opens
// with this meet already picked. The forms themselves are listed in assets/data/forms.json.

let meetForms = { availability: null, signOut: null };

// Reads forms.json once. If it can't be read, the pages simply show no form links.
async function loadMeetForms() {
  try {
    const response = await fetch("./assets/data/forms.json");
    if (response.ok) meetForms = await response.json();
  } catch (error) {
    console.error("Could not load forms.json:", error);
  }
}

// https://docs.google.com/forms/d/e/…/viewform?usp=pp_url&entry.123=Meet%20%231%20%C2%B7%20…
const prefilledFormUrl = (form, meet) => `${form.url}?usp=pp_url&${form.meetField}=${encodeURIComponent(meet.formLabel)}`;

// "2026-12-02" → "Dec 2"
function shortDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// The links for one meet as a single line, or null when there's nothing to show.
function meetFormLinks(meet, today, extraClass = "") {
  if (meet.status || meet.date < today || !meet.formLabel) return null;
  const { availability, signOut } = meetForms;
  const links = [];
  if (availability && today <= meet.availabilityCloses) {
    links.push({ text: "Availability", href: prefilledFormUrl(availability, meet), note: `by ${shortDate(meet.availabilityCloses)}` });
  }
  if (signOut && meet.signOut) links.push({ text: "Sign-out", href: prefilledFormUrl(signOut, meet) });
  if (meet.volunteers) links.push({ text: "Volunteer", href: meet.volunteers });
  if (!links.length) return null;

  const line = document.createElement("div");
  line.className = `flex flex-wrap items-baseline gap-x-3 gap-y-1 ${extraClass}`;
  for (const { text, href, note } of links) {
    const item = document.createElement("span");
    const link = document.createElement("a");
    link.className = "type-small font-medium text-accent underline-offset-2 hover:underline";
    link.textContent = `${text} ↗`;
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener";
    item.append(link);
    if (note) {
      const gray = document.createElement("span");
      gray.className = "type-small text-fg-subtle";
      gray.textContent = ` ${note}`;
      item.append(gray);
    }
    line.append(item);
  }
  return line;
}
