# KR Swim Hub

The team's private back office: one Google Sheet plus one web page only you can open. It holds
the **Roster** (one row per swimmer) and the parts that use it:

- **Mail**: team emails written from blocks with a live preview, sent **one email per family**
  (swimmer + parents together) from headcoach@kettlerunswim.org.
- **Meets**: a Google Form per meet (availability + event requests, and parent sign-outs for away
  meets) that the hub makes and keeps up to date, and a tab per meet for entries.
- **Roll call**: the bus check-off for away meets, on your phone, connected to the sign-outs.

It lives in Google, not on the website. These files are the saved copy; the running copy is in
the **KR Swim Hub** Sheet → Extensions → Apps Script. After changing a file here, paste it there.

| File | What it is | Runs where |
|---|---|---|
| `Hub.gs` | The KR Hub menu, opening the web page, Set up tabs, small shared helpers | Google's computers |
| `Roster.gs` | Lays out the Roster tab and reads swimmers from it (plus the automatic groups) | Google's computers |
| `Mail.gs` | Works out families, sends through the Gmail API, writes the Log and Sent emails tabs | Google's computers |
| `Meets.gs` | Each meet's availability and sign-out forms (kept up to date every night), a tab per meet, the "no answer" group | Google's computers |
| `RollCall.gs` | Roll call: reads who's going and who's signed out, saves each check-off to the meet tab | Google's computers |
| `Index.html` | The email editor page **and the email design** (`renderEmail`) | Your browser |
| `RollCall.html` | The roll call page (made for a phone) | Your browser |

**How the `.gs` files fit together:** Apps Script treats every `.gs` file in a project as one big
file, so a function in `Roster.gs` can be used from `Mail.gs` with nothing extra. The split is only
so you can find things. The one rule: no two files may define the same name.

Shortcuts: **kettlerunswim.org/hub** (and the older /mail) forward to the hub's Google address,
and **kettlerunswim.org/roll-call** to roll call (the same address with `?page=roll` on the end).

The email logo is `src/assets/email/kr-logo-email.png` on the website (email apps don't show SVG).

## Try it on your computer

Double-click `Index.html`. It opens in **demo mode**: made-up families, nothing is sent. Handy
for trying design changes before pasting them into Apps Script.

## Writing an email

- **Text** blocks hold the writing: headings, subheadings, paragraphs, bullet and numbered lists,
  bold, italic and links, from the toolbar (⌘B and ⌘I work too). To link, select the words, then
  click **Link**. An empty line starts a new section (a bit more space). Pasted text keeps only
  those styles, so fonts and colors from Google Docs or other emails don't come along.
- The other blocks (week schedule, upcoming meet, results, button, info box) are fill-in forms,
  because their table layouts are what keep them looking right in every email app.
- Drag a block by its dotted grip to move it. Click a block's name to open or close it. The small
  **+** between blocks adds a new one right there. Removing a block takes two clicks.
- The editor uses two libraries loaded from the internet (Quill for Text, SortableJS for dragging),
  so it needs a connection, even in demo mode.

## Moving from KR Mailer (one time, November 2026)

The mailer became the hub. Same Sheet, same Apps Script project, same web address; only names
and file layout change.

1. In Drive, rename the **KR Swim Mailer** Sheet to **KR Swim Hub**. (Renaming keeps its link, so nothing points at the wrong file.)
2. Open it → **Extensions → Apps Script**. Click the project name at the top left and rename it **KR Swim Hub**.
3. In the file list, **delete `Code.gs`** (⋮ next to it → Delete). Do this first: if the old file
   stays, its functions clash with the new ones.
4. **+** next to Files → **Script**, three times, named `Hub`, `Roster` and `Mail` (Apps Script adds
   `.gs`). Paste this repo's `Hub.gs`, `Roster.gs` and `Mail.gs` into them.
5. Replace everything in `Index.html` with this repo's `Index.html`. Save (⌘S).
6. Reload the Sheet. The menu is now **KR Hub**. Run **KR Hub → Set up tabs**: it renames the
   Contacts tab to **Roster** (same rows, nothing copied) and checks the other tabs.
7. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** The web address stays the same.
8. In the **KR Swim Directory** Sheet, change `Contacts!A1:AA` to `Roster!A1:AA` in cell A1's formula.
9. Open kettlerunswim.org/hub and send yourself a test email.

## One-time setup (a brand-new copy)

1. Signed in as **headcoach@**, make a Google Sheet named **KR Swim Hub** → **Extensions → Apps Script**.
2. Under **Services** (left side): **+** → Gmail API → Add.
3. Delete the starter `Code.gs`. Add script files `Hub`, `Roster`, `Mail` and `Meets`, and an **HTML** file
   `Index`. Paste each from this repo.
4. Save (⌘S). Reload the Sheet: a **KR Hub** menu appears. Run **KR Hub → Set up tabs**
   (approve the permissions the first time). This makes the Roster, Log and Draft tabs.
5. Back in Apps Script: **Deploy → New deployment** → gear ⚙ → **Web app**.
   - Execute as: **Me**
   - Who has access: **Only myself**
   - Deploy, then copy the web app URL. Put it in `src/pages/hub.html` and `src/pages/mail.html`.
6. Add your phone number for the signature: Apps Script → **Project Settings** (gear) → **Script Properties** →
   **Add script property**. Property: `PHONE`. Value: your number. It's kept on Google because this repo is public.

## Roster tab

One row per swimmer. The columns follow the paper Swim Team Contact Form from left to right, so
you can type each form straight across. **KR Hub → Set up tabs** creates them, with dropdowns,
checkboxes and email checks. The hub finds columns by name, so you can move columns or add
your own; just don't rename these:

| Column | What to put |
|---|---|
| Swimmer First / Swimmer Last | Name |
| Grade | 9–12. Grade 12 puts the swimmer in the `seniors` group automatically |
| Best Email, Parent 1 Email, Parent 2 Email | One address per cell. Mail puts all of them on the family's email (duplicates removed). At least one is **required**: swimmers are never emailed without a parent |
| Swimmer Email | Optional (it's not on the paper form) |
| Photos OK | The form asks "Do you **object**?" Object = Yes → put **No** here |
| Groups | Tags separated by commas, e.g. `girls, state team`. Each tag becomes a group button in Mail |
| Active | Checked = gets emails (new rows start checked). Uncheck for graduated, quit, or asked to stop |
| Physical, Acknowledgement, Concussion, Contact Form | Tick each form as it's turned in. Anyone with a box unchecked is in the `missing forms` group |
| Team | Boys or Girls. Splits the meet entries. (It's at the far right because it was added later) |

The other columns (birthdate, address, medical, phones…) are for your records; Mail ignores them.

**Your own columns** (fees paid, cap, T-shirt handed out, jacket…): add them at the **far right**.
The hub ignores columns it doesn't know, and the Directory formula below counts columns from the
left, so anything added on the right never shifts it.

- **Private info stays in the Sheet.** Medical, birthdates, addresses and phones never go in this repo (it's public).
- **Siblings:** give them the same parent emails and they get one shared email.
- **You, coaches, AD, boosters:** tag the row `staff` in Groups. Staff get team emails but never appear
  in the meet forms or meet tabs, and never get the automatic groups (`missing forms`, `seniors`, `no answer`).
  The swimmer name columns can hold your name or stay blank (then put the email in Best Email).
- **Missing forms:** pick the `missing forms` group to email only the families who still owe a form. It disappears once every box is ticked.
- **Older sheets:** a single "Parent Emails" column (comma list) still works. Set up tabs adds the new columns on the right without moving anything.

## Tidy tabs

**KR Hub → Tidy tabs** puts the Sheet in order: Roster, Sent emails, Log, Jackets, then the meet tabs.
It deletes answer tabs from forms the hub no longer uses (moving those forms to the Drive trash),
and hides the working tabs: **Draft** (Mail's saved draft), **Meet template**, and each meet form's
answers tab. Any other tab is listed first, and you choose whether to delete it. To look at a
hidden tab: View → Hidden sheets.

## Meets: a form per meet

Every meet gets its own forms, made by the hub. Each form is about one meet only, so nobody can
answer for the wrong meet, and there's still nothing to copy or rename each week.

| Form | For | Asks | Open |
|---|---|---|---|
| **Meet #1 Availability (Fri, Dec 4)** | every meet | Email (typed, required; see `AVAILABILITY_EMAIL` in `Meets.gs`), swimmer, can you swim, anything Coach should know. Yes → a second page with 1st and 2nd choice event, both required ("I don't care" is a choice) | one meet at a time (below) |
| **Meet #1 Sign-out (Fri, Dec 4)** | meets **not at the WARF** | Email, swimmer(s) (siblings: check each), who consents, released to, acknowledgement | until the end of meet day |

**Changing a form's dates (making it live or not):** edit that meet in
`src/assets/meets/meets-YYYY-YYYY.json` and push. Add either or both:

```json
"availabilityOpens": "2026-12-01",
"availabilityCloses": "2026-12-04"
```

- Open early: an earlier `availabilityOpens`. Close early or keep it shut: an earlier `availabilityCloses`.
- Take down all of a meet's forms: `"status": "postponed"` (or `"canceled"`).
- Delete the line to go back to the automatic date.
- The website follows in about a minute; the forms themselves within the hour (the hub checks
  every hour), or right away with **Meets → Update forms now**.
- The build stops with a plain message if the dates don't make sense (opens after it closes,
  closes after the meet). If two meets' availability overlap, both show on the website.

**When availability is open:** exactly one meet at a time. A meet's availability closes two days
before it (a Friday meet closes Wednesday night), and the next meet's opens the next morning. For
meets close together, give a meet its own last day in the meet file, like Meet #2's
`"availabilityCloses": "2026-12-04"`; the meet after it then opens the day after that. The build
checks the dates line up. For 2026-27:

| Meet | Opens | Closes |
|---|---|---|
| Meet #1 (Fri, Dec 4) | now | Wed, Dec 2 |
| Meet #2 (Tue, Dec 8) | Thu, Dec 3 | Fri, Dec 4 |
| Meet #3 (Sat, Dec 12) | Sat, Dec 5 | Thu, Dec 10 |
| Meet #4 onward | the day after the meet before closes | two days before the meet |

- The forms live in one Drive folder, **KR Swim Hub forms 2026-2027**.
- Each saves its answers into its own **hidden** tab here ("Meet #1 Availability answers").
  You don't need to open them: the meet's tab shows the answers. (To look anyway: View → Hidden sheets.)
- **Newest answer counts.** A swimmer whose plans change fills in the form again.

**Every hour** the hub opens and closes forms by the meet file's dates. **Every night (around 12–1 AM)** it also:
- keeps every open form's questions current (a change to the event list or wording in `Meets.gs`
  reaches forms already made).
- refreshes the swimmer list on every open form: **Active** Roster swimmers, as "Last, First".
  Rows tagged `staff` (you, coaches) are left out. New swimmer? Add them to the Roster; they're
  in the forms the next morning (or use **Meets → Update forms now**).
- opens and closes forms on their dates (a closed form shows Google's own "no longer accepting
  responses" page; Google doesn't allow a custom note on these forms).
- if a form can't be updated, keeps going with the rest, and lists the problem at the end (in
  the Update forms now box, or in the failure email Google sends for the nightly and hourly runs).
- makes forms for a meet that's new on the schedule, and **emails you** to update the website
  links (**Meets → Show website links**, then into `src/assets/data/forms.json`).
- makes the meet's tab the night its availability closes (below).

**Where the meets come from:** the website's meet file. The website's build (`scripts/data.mjs`)
works out each meet's name ("Meet #3", "Districts"), its deadline and whether it needs a sign-out,
and the hub reads those. Change a meet in `src/assets/meets/meets-YYYY-YYYY.json`, push, and the
forms follow that night. (A meet whose date changes gets new forms; the old date's forms close.)

**On the website:** the Meet Schedule has a **Meet forms** card above the schedule with one row per
form, each naming its meet: **Availability for Meet #2** (the meet taking availability now),
**Sign-out for Meet #1** and **Volunteer at Meet #1** (the next meet still to come, through its meet
day). In a busy week they can be different meets; otherwise all three are the same. Everything
moves on by itself. The home page's Next meet links to the card ("Meet forms and schedule").
Share the schedule page once, or post a meet's form link in the group chat.

**Volunteers (SignUpGenius):** every meet in `src/assets/meets/meets-YYYY-YYYY.json` has
`"volunteers": ""`. While it's empty the card shows a grayed "Volunteer, link coming soon". Paste the
meet's SignUpGenius link between the quotes and push, and it becomes a real link. Delete the line
for a meet that has no sign-up.

### Set up the season (once a year)

1. The website must be live with the form details in its meet file (it is for 2026-2027).
2. In Apps Script, paste the current `Hub.gs`, `Roster.gs` and `Meets.gs`. Save.
3. Reload the Sheet → **KR Hub → Set up tabs**, and fill in Team (Boys/Girls) on the Roster.
4. **KR Hub → Meets → Set up season**. Approve any new permissions (Forms, Drive, reaching the website).
   It makes the folder and every meet's forms (a few minutes; if Google stops it partway, run it
   again and it carries on), and turns on the nightly update.
5. It ends with a box of text: paste it into `src/assets/data/forms.json` and push (or send it to
   Claude). The website links appear. Lost it? **Meets → Show website links** shows it again.
6. Open one Availability and one Sign-out link in a private/incognito window to check a parent can
   answer without signing in.

The next season, Set up season asks first, then makes a new folder; last season's forms close and stay.

### A tab per meet (entries)

The night a meet's availability closes (a Friday meet: early Thursday morning), the hub makes a
tab named after it ("Meet #1", "Districts"). Nothing to copy or rename.

- **Top:** going (boys, girls), not going, no answer. Updates as you change Going. If some swimmers
  going have no Team on the Roster, it says how many (fill Team in, then update the tab).
- **A–M, the entries grid:** the same layout as last season's entries sheets, plus exhibition.
  Pick names from the dropdowns: they list only swimmers marked **Going = Yes**, boys in boys'
  events, girls in girls'.
  - **F–I, Entry / Leg 1–4:** who swims for points (a relay's legs, in order).
  - **J–M, Exhibition 1–4:** extra swimmers who swim but don't score. Individual events only: on
    relay rows these cells are gray and won't take a name.
- **O–AA, the swimmers:** Team, **Going** (copied from the meet's availability answers, then yours
  to change), their 1st/2nd choice and notes, **Signed out to** (away meets; fills in by itself as
  parents answer), Ind and Total events entered (exhibition swims count), and **Race #1–4** filled
  in from the grid in event order, e.g. "100 Free (exhibition)" (the same view as Team Manager's
  entries report, for typing them in).
- **Red** = over 2 individual or 4 total events, entered but not going, or the same swimmer twice
  in one event (two legs of a relay, or both entered and exhibition).
- **A small black triangle on a swimmer's name** = their availability came from an email that's on
  the Roster for a different swimmer or family (a teammate answering for them, by accident or not).
  Hover to read which. Emails that aren't on the Roster at all are never flagged, and siblings
  sharing a parent's email aren't either. Every answer's email is also in the meet's hidden
  Availability answers tab.
- Someone not on the list (forgot to answer, new swimmer)? Type their name in the next empty row
  of O ("Last, First") and set Going to Yes.

**It keeps itself up to date until meet day.** Every night, the swimmer list takes in new form
answers and new Roster swimmers (added at the bottom), and Team is recopied from the Roster.
Your entries are never touched, and neither are your changes in the list, unless that swimmer
sends a newer answer: then their row shows it.

**Starting entries early:** **Meets → Make or update next meet's tab** makes the tab now. Work in it
as much as you like; it keeps taking in answers until the deadline (nightly, or run the same menu
item to update it right away). Nothing to refresh or rebuild.

The layout comes from a hidden **Meet template** tab. To change every future meet's grid (say, add
Relay C rows): View → Hidden sheets → Meet template, add or remove rows, hide it again.
Don't add columns.

### The "no answer" email group

While a meet is taking availability, Mail shows a group like **no answer: Meet #2**: every
Active swimmer (not staff) who hasn't answered for the soonest open meet. Send a reminder to just them.
It follows the next meet automatically.

If a nightly update ever fails (say the website was down), Google emails you the error and the
forms keep last night's lists. **Meets → Update forms now** tries again.

## Roll call (away meets)

Open **kettlerunswim.org/roll-call** on your phone (or the **Roll call** link at the top of the
email page) and add it to your home screen. It opens on the current away meet (any meet not at
the WARF) and stays on it until 6 AM the next day, so a late bus home still finds it. The menu
next to the buttons picks another meet.

- **Who's listed:** swimmers marked **Going = Yes** on the meet's tab, by last name. Anyone else is
  in the folded **Not marked going** list at the bottom; tap one who shows up and they join the list.
- **Bus there:** tap each swimmer's row as they get on (the circle fills green with a check and the
  time shows). **Own ride** = got to the pool another way. The count ("Bus there 17 of 20")
  leaves out own rides.
- **Bus home** (it switches to this once the meet has started): swimmers a parent signed out are
  listed apart under **Signed out**, with who they're released to and who signed them out. Tap
  one when you hand them off ("Left with Pat Ege, 9:35 PM"). If their adult doesn't come,
  **Riding bus** moves them back onto the bus list. Everyone else should be on the bus.
- **Not checked** hides everyone already checked, so you see only who's missing.
- **Sign-out form** (on Bus home, next to the Signed out heading) opens the meet's form, so a parent
  at the pool can fill it in on your phone. It shows up on the list within half a minute.

**No signal on the bus?** Taps are kept on the phone (even if you close the page) and saved
when there's signal again, with the time they were really made. The pill in the black band at
the top says how many are waiting (it normally says when the list was last updated; tap it to
refresh).

**Where it's saved:** two columns on the meet tab, **AF Bus there** and **AG Bus home** ("On bus
5:02 PM", "Own ride", "Released 9:35 PM"), added the first time you open that meet's roll call.
A second coach on their own phone sees the same list (refreshed every 30 seconds), and you keep a
record. You can type or clear these cells in the Sheet too.

If the meet has no tab yet, roll call offers a button to make it (the same as
**Meets → Make or update next meet's tab**).

## Sharing contacts with team parents (the Directory)

Never share the hub Sheet: anyone who can open a spreadsheet can see every tab (hidden ones
too), and editors can change the sending code. Instead, a separate **KR Swim Directory** Sheet
copies only the columns parents need. It updates by itself when you edit the Roster.

1. Signed in as headcoach@, make a new Google Sheet named **KR Swim Directory**.
2. In cell A1, paste this formula, replacing `HUB_SHEET_URL` with the hub Sheet's address (from the browser bar):

   ```
   =QUERY(IMPORTRANGE("HUB_SHEET_URL", "Roster!A1:AA"),
     "select Col1, Col3, Col4, Col13, Col14, Col15, Col16, Col17, Col18, Col11, Col12
      where Col22 = true and Col1 is not null order by Col3, Col1", 1)
   ```

3. Click **Allow access** when A1 asks (one time).
4. **Share → add the parents as Viewer** (never Editor), then in the gear ⚙ untick
   *Viewers and commenters can see the option to download, print, and copy*.

**What the formula does:** `IMPORTRANGE` pulls the Roster tab from the other file, and `QUERY`
keeps only some columns (`Col1` = column A, `Col3` = column C…) for active swimmers, sorted by last name.
That's swimmer name, grade, both parents' names/phones/emails, and the best email/phone. It never
pulls birthdate, address, medical, club, photos, groups, forms or notes.

**Why Viewer only:** once you click Allow access, any *editor* of the Directory could change the
formula to pull the private columns too. Viewers can't change the formula.

**If you move columns in the Roster, or add one in the middle**, the column numbers shift. Fix the numbers in the formula.

## Sent emails tab

Every real send adds one row here (made automatically the first time): date, subject, groups,
how many families, and the email's content. In the editor, the template menu lists your recent
ones under **Past emails**, so you can open last week's update, change what's new and send it.
The content is saved as blocks, not HTML, so a reused email always gets the current design.
The exact copy families received is in headcoach@'s Sent folder.

## If you see "No HTML file named Index was found"

The file list on the left in Apps Script must show exactly `Index.html`: capital I, one `.html`.
If it says `index.html`, `Index.html.html` or `Index.gs`, fix it with the ⋮ next to the file
(for `Index.gs`, delete it and create an **HTML** file instead). Then publish a new version
(next section), because the web address keeps running the last version you deployed.

## Updating the code later

Paste the new file into Apps Script and save. Then **Deploy → Manage deployments → ✏️ Edit →
Version: New version → Deploy**. The bookmark stays the same. (Skipping this step means the
bookmark keeps running the old code.)

## Limits

Sending uses the Gmail API, which doesn't count against Apps Script's 100-a-day email limit.
Gmail's own Workspace limit (about 2,000 recipients a day) still applies — far more than we need.
Every send is written to the Log tab, and a copy lands in headcoach@'s Sent folder.
