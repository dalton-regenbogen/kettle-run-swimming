// Builds the website from src/ into dist/.
//
//   src/pages/*.html     → dist/*.html          (include comments replaced with partials,
//                                                current page marked in the nav)
//   src/assets, src/js   → dist/assets, dist/js (copied; the data files you edit are checked
//                                                and expanded first — see scripts/data.mjs)
//   src/css/input.css    → dist/css/output.css  (compiled by Tailwind)
//   CNAME                → dist/CNAME           (keeps the custom domain working)
//   last: every page's links to ./js and ./css files get ?v=<fingerprint> (step 6, cache-busting)
//
// Usage:
//   node scripts/build.mjs            build once
//   node scripts/build.mjs --minify   build once with compressed CSS (for publishing)

import fs from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { Problems, readJson, expandMeets, expandPractices, checkImportantDates, checkForms } from "./data.mjs";

const SRC = "src";
const OUT = "dist";
const minify = process.argv.includes("--minify");

// Matches comments like <!-- include: header.html --> and captures the file name.
const INCLUDE = /<!-- include: (.+?) -->/g;

// 1. Check the data files first. If anything is wrong, stop here — before touching dist/ — so the
//    last good build stays in place and a typo never gets published.
const problems = new Problems();
const DATA = `${SRC}/assets/data`;
const MEETS = `${SRC}/assets/meets`;
const lookups = {
  schools: readJson(`${MEETS}/schools.json`, problems) ?? {},
  pools: readJson(`${MEETS}/pools.json`, problems) ?? {},
};
const meetIndex = readJson(`${MEETS}/meets-index.json`, problems);
const expandedMeets = {}; // file name → expanded season
for (const { file } of meetIndex?.seasons ?? []) {
  const path = `${MEETS}/${file}`;
  if (!fs.existsSync(path)) {
    problems.add(`${MEETS}/meets-index.json`, "", `lists "${file}", but that file doesn't exist.`);
    continue;
  }
  expandedMeets[file] = expandMeets(readJson(path, problems), lookups, problems, path);
}
// Practices on a meet day are turned off automatically, so the practice schedule needs the newest
// season's meet dates.
const newestMeets = expandedMeets[meetIndex?.seasons?.[0]?.file]?.meets ?? [];
const practicePath = `${DATA}/practice-schedule.json`;
const expandedPractices = expandPractices(readJson(practicePath, problems), new Set(newestMeets.map((m) => m.date)), problems, practicePath);
checkImportantDates(readJson(`${DATA}/importantDates.json`, problems), problems, `${DATA}/importantDates.json`);
checkForms(readJson(`${DATA}/forms.json`, problems), problems, `${DATA}/forms.json`);
for (const path of [`${DATA}/season.json`, `${DATA}/records.json`, `${DATA}/records-meta.json`]) readJson(path, problems);

if (problems.list.length) {
  console.error(`\nThe site wasn't built — please fix ${problems.list.length === 1 ? "this" : `these ${problems.list.length} things`} in your data files:\n`);
  for (const problem of problems.list) console.error(`  • ${problem}`);
  console.error("");
  process.exit(1);
}

// 2. Start fresh so deleted or renamed pages don't linger in dist/.
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);

// 3. Copy files that need no changes, then write the expanded data over the copied originals.
for (const folder of ["assets", "js"]) {
  fs.cpSync(`${SRC}/${folder}`, `${OUT}/${folder}`, { recursive: true });
}
fs.copyFileSync("CNAME", `${OUT}/CNAME`);
for (const [file, season] of Object.entries(expandedMeets)) {
  fs.writeFileSync(`${OUT}/assets/meets/${file}`, JSON.stringify(season, null, 2));
}
fs.writeFileSync(`${OUT}/assets/data/practice-schedule.json`, JSON.stringify(expandedPractices, null, 2));

// 4. Build each page by swapping include comments for partial files.
const pages = fs.readdirSync(`${SRC}/pages`).filter((file) => file.endsWith(".html"));

for (const file of pages) {
  const page = fs.readFileSync(`${SRC}/pages/${file}`, "utf8");
  let html = page.replace(INCLUDE, (match, name) => {
    const partialPath = `${SRC}/partials/${name}`;
    if (!fs.existsSync(partialPath)) {
      throw new Error(`${file} includes "${name}", but ${partialPath} does not exist.`);
    }
    return fs.readFileSync(partialPath, "utf8");
  });

  // Mark this page's own nav links as the current page. The header is shared by
  // every page, so it can't know which link to highlight — the build fills it in.
  html = html.replaceAll(
    `data-nav-link href="./${file}"`,
    `data-nav-link href="./${file}" aria-current="page"`,
  );

  fs.writeFileSync(`${OUT}/${file}`, html);
}
console.log(`Built ${pages.length} pages.`);

// 5. Compile the CSS. This runs the same Tailwind command you'd type in the terminal.
execSync(
  `npx tailwindcss -i ${SRC}/css/input.css -o ${OUT}/css/output.css${minify ? " --minify" : ""}`,
  { stdio: "inherit" }, // show Tailwind's output in this terminal
);

// 6. Cache-busting. Browsers keep the site's scripts and CSS for 10 minutes (GitHub Pages' setting).
//    Right after a publish, a browser could pair a new page with its saved copy of an old script,
//    and the page breaks until the copy expires. So every link to our own JS and CSS gets a short
//    fingerprint of the file's contents: ./js/home.js → ./js/home.js?v=3f9a1c2b. When a file
//    changes, its fingerprint (and so its link) changes, and browsers fetch the new one; files
//    that didn't change keep the same link and stay cached. The src/ pages never show this; only
//    the built pages in dist/ do.
const fingerprints = new Map(); // "js/home.js" → "3f9a1c2b"
const fingerprint = (path) => {
  if (!fingerprints.has(path)) {
    const file = `${OUT}/${path}`;
    fingerprints.set(path, fs.existsSync(file) ? createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 8) : null);
  }
  return fingerprints.get(path);
};
for (const file of pages) {
  const html = fs.readFileSync(`${OUT}/${file}`, "utf8").replace(
    /(src|href)="\.\/((?:js|css)\/[^"?#]+\.(?:js|css))"/g,
    (match, attribute, path) => (fingerprint(path) ? `${attribute}="./${path}?v=${fingerprint(path)}"` : match),
  );
  fs.writeFileSync(`${OUT}/${file}`, html);
}
