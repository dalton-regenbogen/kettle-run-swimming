# KR Swim Hub

The team's private back office: one Google Sheet plus one web page only you can open. It holds
the **Roster** (one row per swimmer) and the parts that use it:

- **Mail**: team emails written from blocks with a live preview, sent **one email per family**
  (swimmer + parents together) from headcoach@kettlerunswim.org.
- **Meets**: two season-long forms (availability + event requests, and parent sign-outs) that
  update themselves every night. Coming next: a tab per meet for entries, and bus roll call.

It lives in Google, not on the website. These files are the saved copy; the running copy is in
the **KR Swim Hub** Sheet → Extensions → Apps Script. After changing a file here, paste it there.

| File | What it is | Runs where |
|---|---|---|
| `Hub.gs` | The KR Hub menu, opening the web page, Set up tabs, small shared helpers | Google's computers |
| `Roster.gs` | Lays out the Roster tab and reads swimmers from it (plus the automatic groups) | Google's computers |
| `Mail.gs` | Works out families, sends through the Gmail API, writes the Log and Sent emails tabs | Google's computers |
| `Meets.gs` | Makes the season's availability and sign-out forms and updates their lists every night | Google's computers |
| `Index.html` | The web page (now the email editor) **and the email design** (`renderEmail`) | Your browser |

**How the `.gs` files fit together:** Apps Script treats every `.gs` file in a project as one big
file, so a function in `Roster.gs` can be used from `Mail.gs` with nothing extra. The split is only
so you can find things. The one rule: no two files may define the same name.

Shortcuts: **kettlerunswim.org/hub** (and the older /mail) forward to the hub's Google address.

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
- **Coaches, AD, boosters:** leave the swimmer columns blank, put their email in Best Email, tag `staff`.
- **Missing forms:** pick the `missing forms` group to email only the families who still owe a form. It disappears once every box is ticked.
- **Older sheets:** a single "Parent Emails" column (comma list) still works. Set up tabs adds the new columns on the right without moving anything.

## Meets: the season forms

Two Google Forms cover the whole season, so there's nothing to copy or rename each week.

| Form | Who | Asks | Answers go to |
|---|---|---|---|
| **KR Swim · Meet Availability** | Swimmers | Name, meet, can you swim (Yes → 1st and 2nd choice event), notes | **Availability answers** tab |
| **KR Swim · Athlete Sign-out** | Parents | Swimmer(s), meet(s), who consents, released to, when, acknowledgement | **Sign-out answers** tab |

**Every night (around 12–1 AM)** the hub updates both forms:
- Swimmer lists = every **Active** swimmer on the Roster, as "Last, First". New swimmer? Add them to the Roster; they're in the forms the next morning (or use **Meets → Update forms now**).
- Availability's meet list = meets still taking answers. A meet drops off two days before (a Friday meet closes Wednesday night).
- Sign-out's meet list = meets **not at the WARF**, until meet day. Parents can check several meets at once.
- Canceled or postponed meets never appear. With nothing open, a form says it's closed.

**Where the meets come from:** the website's meet file. The website's build (`scripts/data.mjs`)
works out each meet's name ("Meet #3", "Districts"), how it's listed in the forms, its deadline
and whether it needs sign-outs, and the hub reads those. Change a meet in
`src/assets/meets/meets-YYYY-YYYY.json`, push, and the forms follow that night.

**On the website:** every upcoming meet on the Meet Schedule (and the home page's Next meet) gets
**Availability** (until its deadline), **Sign-out** (away from the WARF) and **Volunteer** (when the
meet has a SignUpGenius link: add `"volunteers": "https://…"` to that meet). The form links open
with the meet already picked. You share one link all season: the schedule page.

**Newest answer counts.** A swimmer whose plans change fills in the form again.

### Set up the season (once a year)

1. Push the website first, so its meet file has the form details.
2. Add `Meets.gs` to Apps Script (**+** → Script → `Meets`), paste it, and update `Hub.gs` and `Roster.gs`. Save.
3. Reload the Sheet → **KR Hub → Set up tabs** (adds the Team column) and fill in Boys/Girls.
4. **KR Hub → Meets → Set up season**. Approve the new permissions (Forms, and reaching the website).
   It makes both forms (in your Drive), links their answers to this Sheet, fills them and turns on the nightly update.
5. It ends with a box of text: paste it into `src/assets/data/forms.json` and push. The website links appear.
   (Lost it? **Meets → Show website links** shows it again.)
6. Open each form's link in a private/incognito window to check a parent can answer without signing in.

If a nightly update ever fails (say the website was down), Google emails you the error and the
forms keep last night's lists. **Meets → Update forms now** tries again.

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
