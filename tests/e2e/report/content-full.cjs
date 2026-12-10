// Written content of the full QA report for the live site (https://lendly.live) with the sequential
// test-case IDs of Test-Cases-and-Results-Sequential-IDs.xlsx: the 151 cases of the December 3 run
// and the 296 new cases run in seven batches on December 9–10, 2026. Results and screenshots come
// from artifacts-full-2026-12-10/ (built by merging those runs).
// Build: node tests/e2e/report/build-report.cjs --content content-full.cjs --artifacts tests/e2e/artifacts-full-2026-12-10
const fs = require('fs');
const path = require('path');
const base = require('./content.cjs');
const hosted = require('./content-hosted.cjs');
const live = require('./content-live.cjs');

const ART = path.join(__dirname, '..', 'artifacts-full-2026-12-10');
const results = fs.readFileSync(path.join(ART, 'results.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const automated = JSON.parse(fs.readFileSync(path.join(ART, 'workbook-automated.json'), 'utf8'));
const notRunSheet = JSON.parse(fs.readFileSync(path.join(ART, 'workbook-not-run.json'), 'utf8'));
const run = results.length;
const passed = results.filter((r) => r.result === 'PASS').length;

// New cases that could not run automatically on the live site, and why.
const NEW_NOT_RUN = {
  'UI-71': ['Needs 11 pending ID applications, which means 11 separate unverified accounts with real ID photos', 'Not covered'],
  'UI-142': ['Needs a listing without map coordinates; every listing created on the live site gets a pin', 'Not covered (legacy data)'],
  'UI-238': ['Needs two reviews saved in the same second, which cannot be arranged through the website', 'Not covered (needs seeded timestamps)'],
  'UI-247': ['Needs reviews written by a suspended and a deleted member; the shared test accounts are not suspended or deleted', 'Not covered'],
  'UI-267': ['Needs two messages saved in the same second, which cannot be arranged through the website', 'Not covered (needs seeded timestamps)'],
  'IT-07': ['Needs a member created with a one-character password, which signup does not allow', 'Not covered (legacy data)'],
};
const wb = Object.fromEntries(automated.map((w) => [w.id, w]));
const newNotRunRows = Object.entries(NEW_NOT_RUN).map(([id, [why, where]]) => [`**${id}** ${wb[id].tc.split('\n')[0]}`, wb[id].req, why, where]);

module.exports = {
  title: 'Lendly QA Test Report — lendly.live (Sequential Test IDs)',
  tester: base.tester,
  reportDate: '2026-12-10T08:00:00+08:00',

  levelDefs: [
    { prefix: 'UI', name: 'Browser UI testing', blurb: 'Form validation, input limits, keyboard use and on-screen updates checked in the real browser across every module (login, registration, profile, ID review, listings, search, map, requests, cart, payments, scheduling, cancellation, returns, reviews, profiles, messages, notifications and the admin pages).' },
    { prefix: 'IT', name: 'Integration testing', blurb: base.levels.IT },
    { prefix: 'ST', name: 'System testing (end-to-end)', blurb: 'One complete rental on the live site, from the owner wallet and a new listing to reviews, following the Requirements v2 process flow.' },
    { prefix: 'SM', name: 'Smoke tests', blurb: base.levels.SM },
    ...hosted.levelDefs.filter((l) => ['HIT', 'HST', 'HSM'].includes(l.prefix))
      .map((l) => ({ ...l, name: l.name.replace('(hosted)', '— live environment'), blurb: l.blurb.replace(/deployed site/g, 'live site') })),
  ],

  summaryCoverage: `The test-case list has ${automated.length} automated cases with sequential IDs. ${run} were run on https://lendly.live: the 151 earlier cases in the December 3, 2026 run and the 296 new cases in seven batches on December 9–10, 2026. ${automated.length - run} new cases need data that cannot be created on a live site and are listed under "Not run automatically on the live site", together with the 19 cases covered by the manual tests (12 of 12 passed). Three new cases failed and are reported as defects H-10, H-11 and O-06.`,
  executionNote: `Automated: ${run} of ${automated.length} run (${Math.round((run / automated.length) * 1000) / 10}%); the other ${automated.length - run} need data a live site cannot provide (see "Not run automatically on the live site"). Manual: 12 of 12.`,
  openSevere: 'None at Severity 1. H-06 (a Railway setting for uploads) is still to be switched on',
  verdict: `GO with open defects: ${passed} of ${run} automated cases passed and 12 of 12 manual. Fix H-10, H-11 and O-06, and switch on the storage bucket (H-06) before real users`,

  environment: [
    ['Site under test', '`https://lendly.live` (production)'],
    ['Code version', 'Team\'s latest `main` (`b41ec21`, "changing name"), pulled before the December 9–10 runs; the earlier 151 cases ran on `7cdc0fe` (December 3)'],
    ['Requirements baseline', 'Lendly Revised Requirements v2: FR-01 to FR-89, NFR-01 to NFR-26. Some new test cases also cite FR-90 and NFR-28, which are not in v2; they are listed as given in the test-case file.'],
    ['Test cases', '`Test-Cases-and-Results-Sequential-IDs.xlsx`: 447 automated cases renumbered in sequence (the "Previous ID" column keeps the old number), 12 manual cases, and 19 cases covered by the manual tests'],
    ['Test runs', 'December 3, 2026, 7:47–8:16 PM: the earlier 151 cases. December 9–10, 2026: the 296 new cases in seven batches by area. Failed tests were checked: when the cause was the test script (for example a changed page layout), the script was fixed and only that test was run again'],
    ['Test scripts', 'Branch `qa/hosted-tests`: `tests/e2e/specs/` and `specs-hosted*/` (earlier cases), `specs-batch1/` to `specs-batch7/` (new cases, each with its own test-data setup)'],
    ['Tool', 'Selenium WebDriver protocol via WebdriverIO 10 + ChromeDriver 158, Mocha'],
    ['Browser / OS', 'Google Chrome 158.0.8127.108 (visible, maximized) on Windows 11, over a home internet connection'],
    ['Accounts', 'The team\'s live-site test accounts (an admin and five members: Marco Reyes, Isabella Cruz, Joshua Garcia, Camille Mendoza, Andre Cachola), plus the tester\'s own spare Gmail addresses for sign-up and email-change cases; those accounts were closed after each test. Passwords are kept in a local file outside git.'],
    ['Test data', 'Created through the website by each batch\'s setup: QA listings tagged with a run code, owner e-wallets, and bookings taken as far as each test needs (requested, paid, handed over, active, completed, reviewed)'],
    ['Evidence', 'A full-screen screenshot after every test (taskbar clock visible). The tester\'s ID photos used in UI-70 to UI-73 are pixelated in the screenshots'],
  ],

  findingsLead: `${passed} of ${run} automated cases passed. The three failures are real app defects (not test problems) and are listed first: H-10 (signup throttle), H-11 (back-to-back hourly bookings) and O-06 (fractional purchase year). H-06 remains a Railway setting to switch on. O-03 is now fixed: ID review times show Philippine time. Other observations are low and do not block release.`,
  findings: [
    ['H-10', 'Signup rate limit does not work on the live site', 'UI-41: submit the registration form 6 times within a minute from the same connection, each with a valid new Gmail.', 'The 6th signup within a minute is refused ("Too many attempts"), as the app allows 5 per minute', 'The 6th signup, about 10 seconds after the first, still created an account. The limit is in the code but has no effect on the live site, so bots could create many accounts quickly.', 'Medium'],
    ['H-11', 'A back-to-back hourly booking is refused', 'IT-38: listing booked 9:00–10:00 AM on a date; a second renter requests 10:00–11:00 AM on the same date.', 'The request is accepted, because the periods only meet at 10:00', '"These dates are no longer available for this item." The overlap check (`Listing::hasApprovedOverlap`) compares whole dates and ignores the booked hours, so one hourly booking blocks the rest of that day for other renters.', 'Medium'],
    ['O-06', 'A fractional purchase year is accepted', 'UI-82: listing wizard, enter 2020.5 as the year purchased, continue.', 'A "whole year" error', 'The value is accepted without an error and saved as 2020 (the decimal is dropped).', 'Low'],
    live.findings.find((f) => f[0] === 'H-06').map((c, i) => (i === 2 ? 'A listing photo uploaded on December 3 returned 404 after the December 4 deployment (Evidence EV-07). Photos uploaded on December 9–10 load, but from the server’s own disk (`/storage/…`).' : i === 4 ? 'Uploaded files are still stored on the server’s own disk (listing photos load from `/storage/…`), so they will be lost on the next redeploy unless the storage bucket from commit 7cdc0fe is switched on in Railway. No redeploy happened during this test cycle, so the loss itself was not seen again.' : c)),
    ['O-07', 'Map search box has no accessible name', 'Map page: inspect the search input.', 'The input has a label or aria-label (as the search button does)', 'The input only has the placeholder "Search", so screen readers announce it without a name. Search itself works.', 'Low'],
    ['O-03', 'FIXED: ID review times now show Philippine time', 'Admin › ID reviews, December 10: a submission made at 3:38 AM.', 'Times in Philippine time', 'Shown as "Dec 10, 2026 3:38 AM (Philippine time)". Fixed since the November report.', 'Low'],
    // Earlier observations, with test numbers updated to the sequential IDs.
    ...live.findings.filter((f) => ['O-05', 'O-04', 'O-02', 'O-01'].includes(f[0]))
      .map((f) => f.map((c) => c.replace('IT-41: owner dashboard', 'Owner dashboard').replace('IT-41 now checks', 'The test now checks').replace(/HSM-04/g, 'HSM-05'))),
  ],
  envNotes: [
    'Each batch creates its own test data through the website first (listings, wallets and bookings), then runs its tests. When a run was interrupted, setup resumed where it stopped.',
    'Some new cases were adapted to what the live site allows, keeping their purpose: UI-248 checks that a review written today shows the Philippine date (reviews cannot be back-dated); UI-270 searches for an existing member name; UI-281 and UI-282 use the 27 bookings of batch 6 instead of exactly 16; the listing-inquiry box in UI-271 has the same id as the chat box (#chat-message-body).',
    'During a first attempt of UI-205, the browser accepted the "cancel this booking?" prompt on its own, so one QA booking ("Schedule Paid") was cancelled. UI-205 was then run on a new booking, where the prompt was answered Cancel as the case requires. Tests that had used the cancelled booking were run again on the new one.',
    'Several QA listings now have a higher price, because the price-change cases (IT-36, IT-40, IT-44) edit the price while a request is open.',
    'The identity cases used a spare Gmail account of the tester, which was closed afterwards. For UI-70 to UI-73 the tester supplied their own ID photos (the face check needs a real portrait); the QA submission was rejected afterwards, which deletes the photos, and the photos are pixelated in the screenshots.',
    'The admin payment-settings cases did not change any setting: out-of-range values are refused, and the saved values were compared before and after.',
    'QA listings, bookings, reviews and messages stay on the live site as test evidence; their names start with the run code (for example QBZFBR, QD7GGK, QEKLEN, QF…).',
    ...live.envNotes.filter((n) => /two member accounts|Suspending a member|admin fee test|Payment references|Time-based rules/.test(n)),
  ],
  evidence: live.evidence,
  recommendations: [
    ['Fix', [
      'H-11: pass the booking’s start and end times into the overlap check (`hasApprovedOverlap` → `RentalPeriod::applyOverlap($requests, $startDate, $lastDate, $startsAt, $endsAt)`), so hourly bookings only block their own hours.',
      'H-10: check the signup rate limiter on Railway (cache driver and the client IP behind the proxy, for example trusted proxies), then re-run UI-41.',
      'O-06: require a whole number for the purchase year (integer rule and step="1").',
      'H-06: switch on the storage bucket from commit 7cdc0fe on Railway (LENDLY_UPLOADS_DRIVER=s3 and the bucket variables, following docs/railway-uploads.md).',
      'O-07: add aria-label="Search the map" to the map search input.',
      ...live.recommendations[0][1].filter((t) => /^O-05|^O-04|^O-02/.test(t)),
    ]],
    ['Test next', [
      'Re-run UI-41, IT-38 and UI-82 after the fixes.',
      'Re-test H-06 after a redeploy: upload a listing photo, redeploy, and check that it still loads.',
      'If seeded test data becomes available (a staging copy), run the six cases listed under "Not run automatically on the live site".',
    ]],
  ],

  traceLead: 'Each functional requirement and the tests that verified it on the live site, plus the non-functional requirements checked by the live-environment tests. A requirement shows Fail when any one of its tests failed; the failed test is named in brackets. All Fail rows come from the same three failed tests (UI-41, IT-38 and UI-82), because each of those tests covers more than one requirement; the other tests on those rows passed.',
  modules: live.modules,
  notCovered: live.notCovered,
  manualStatus: live.manualStatus,
  manualHeading: live.manualHeading,
  manualTable: true,
  manualLead: live.manualLead,
  manualTests: live.manualTests,

  notRun: {
    heading: 'Not run automatically on the live site',
    lead: `These ${notRunSheet.length + newNotRunRows.length} test cases need data a live site cannot provide (real inboxes and ID photos, a second renter, days to pass, or seeded timestamps). The last column shows how each one was covered.`,
    rows: [...notRunSheet.map((r) => [`**${r.tc.split(' ')[0]}** ${r.tc.split(' ').slice(1).join(' ')}`, r.req, r.why, r.where]), ...newNotRunRows],
  },

  howToRun: {
    lead: 'Run from Git Bash in the project folder (Node and Chrome are needed). Put the live-site logins in `tests/e2e/.env.hosted` (not committed).',
    steps: [
      'Earlier cases: `npm run test:e2e:hosted:full`.',
      'New cases, one batch at a time: `npx wdio run tests/e2e/wdio.batch1.conf.cjs` (batch 1 to 7; batch 7 also has `wdio.batch7id.conf.cjs` for the identity cases, which need a verified spare Gmail). Each batch creates its test data first. Chrome opens visibly; do not use the computer during a run.',
      'Rebuild this report: `node tests/e2e/report/build-report.cjs --content content-full.cjs --artifacts tests/e2e/artifacts-full-2026-12-10`.',
    ],
    commands: ['npx wdio run tests/e2e/wdio.batch1.conf.cjs', 'node tests/e2e/report/build-report.cjs --content content-full.cjs --artifacts tests/e2e/artifacts-full-2026-12-10'],
    after: 'Screenshots are saved per batch in `tests/e2e/artifacts-batchN/screens/`, one per test, named by test ID and result.',
  },
};
