// Written content of the QA report for the live site (https://lendly.live): the Selenium suite
// (unit, integration, system, smoke) plus the live-environment checks and the tester's manual
// tests. Only live-site testing is reported. Test rows, results, timestamps and screenshots come
// from the last run in artifacts-hosted-full/.
// Build: node tests/e2e/report/build-report.cjs --content content-live.cjs --artifacts tests/e2e/artifacts-hosted-full
const base = require('./content.cjs');
const hosted = require('./content-hosted.cjs');
const { NOT_ON_HOSTED } = require('../wdio.hosted-full.conf.cjs');
const MANUAL = require('./manual-live.cjs');

// Which manual case covers each automated case that cannot run on the live site.
const MANUAL_FOR = {
  'UT-07': 'MT-12', 'IT-06': 'MT-16', 'IT-28': 'MT-20', 'IT-29': 'MT-11', 'IT-32': 'MT-13', 'IT-33': 'MT-14', 'IT-34': 'MT-19',
  'IT-37': 'MT-17', 'IT-56': 'MT-17', 'IT-59': 'MT-18', 'IT-64': 'MT-21', 'ST-01': 'MT-10', 'ST-02': 'MT-10', 'ST-03': 'MT-15',
};
const coveredBy = (id) => {
  const m = MANUAL.find((x) => x.id === MANUAL_FOR[id]);
  if (m) return `Manual test ${m.id} (${m.result})`;
  return /dates in the database/.test(NOT_ON_HOSTED[id] || '') ? 'Not covered (time-based)' : 'Not covered';
};

const TITLES = {
  'UT-07': 'ID review form blocks submission without the ID photo, selfie and consent', 'IT-06': 'Approving one request auto-declines an overlapping request',
  'IT-28': 'Admin suspends an account and that user can no longer log in',
  'IT-29': 'Password reset with the emailed six-digit code', 'IT-32': 'A member without approved ID cannot publish a listing',
  'IT-33': 'Admin rejects an ID submission with a reason', 'IT-34': 'Changing the profile name clears ID approval',
  'IT-37': 'Renter joins the waitlist for booked dates', 'IT-43': 'Due Soon a day before the return date',
  'IT-44': 'Daily return reminder', 'IT-45': 'Overdue status and notices', 'IT-46': 'Late fee per overdue day',
  'IT-47': 'Unpaid reservation expires', 'IT-56': 'Renter 2 joins the waitlist for booked dates',
  'IT-59': 'Freed dates trigger one waitlist alert', 'IT-64': 'Member closes the account',
  'ST-01': 'Owner registers with Gmail and confirms the email', 'ST-02': 'Renter registers with Gmail and confirms the email',
  'ST-03': 'Admin approves both members\' ID reviews',
};
const REQS = {
  'UT-07': 'FR-58', 'IT-06': 'FR-12', 'IT-28': 'FR-26', 'IT-29': 'FR-04', 'IT-32': 'FR-61', 'IT-33': 'FR-60, FR-58', 'IT-34': 'FR-62', 'IT-37': 'FR-70',
  'IT-43': 'FR-19', 'IT-44': 'FR-20', 'IT-45': 'FR-19, FR-20', 'IT-46': 'FR-79', 'IT-47': 'FR-74', 'IT-56': 'FR-70', 'IT-59': 'FR-71',
  'IT-64': 'FR-88', 'ST-01': 'FR-01, FR-02', 'ST-02': 'FR-01, FR-02', 'ST-03': 'FR-39, FR-60, FR-61',
};
// Why each case cannot run automatically on a live site, worded without reference to other environments.
const WHY = {
  'UT-07': 'Needs a member without an approved ID (tested by hand)',
  'IT-06': 'Needs a second ID-approved renter account (tested by hand)',
  'IT-28': 'Suspending a member also removes its ID approval, so it is not run on the shared test accounts (tested by hand)',
  'IT-29': 'The reset code is emailed to a real inbox (tested by hand)',
  'IT-32': 'Needs a member without an approved ID (tested by hand)',
  'IT-33': 'Needs a pending ID submission with real photos (tested by hand)',
  'IT-34': 'Would remove the test renter\'s ID approval (tested by hand)',
  'IT-37': 'Needs a second ID-approved renter account (tested by hand)',
  'IT-43': 'Time-based: needs days to pass', 'IT-44': 'Time-based: needs days to pass and the scheduler',
  'IT-45': 'Time-based: needs days to pass', 'IT-46': 'Time-based: needs overdue days',
  'IT-47': 'Time-based: needs the payment deadline to pass',
  'IT-56': 'Needs a second ID-approved renter account (tested by hand)',
  'IT-59': 'Needs a second renter and the scheduler (tested by hand)',
  'IT-64': 'Would close a test account (tested by hand)',
  'ST-01': 'Registration needs the emailed confirmation link (tested by hand)',
  'ST-02': 'Registration needs the emailed confirmation link (tested by hand)',
  'ST-03': 'Needs ID submissions with real photos (tested by hand)',
};

module.exports = {
  title: 'Lendly QA Test Report — Live Site (lendly.live)',
  tester: base.tester,

  levelDefs: [
    { prefix: 'UT', name: 'Unit testing', blurb: base.levels.UT },
    { prefix: 'IT', name: 'Integration testing', blurb: base.levels.IT },
    { prefix: 'ST', name: 'System testing (end-to-end)', blurb: 'One complete rental on the live site, from the owner wallet and a new listing to reviews, following the Requirements v2 process flow (registration and ID approval are covered by the manual tests).' },
    { prefix: 'SM', name: 'Smoke tests', blurb: base.levels.SM },
    { prefix: 'UI', name: 'Browser UI testing', blurb: 'The 19 new test cases from the team’s expanded test-case list (UI-01 to UI-20; UI-11 was removed by the team on December 4, 2026): form validation, keyboard use and live screen updates checked in the real browser (login, registration, password checklist, marketplace filters, listing form, rental request, payment proof and password reset).' },
    ...hosted.levelDefs.map((l) => ({ ...l, name: l.name.replace('(hosted)', '— live environment'), blurb: l.blurb.replace(/deployed site/g, 'live site') })),
  ],

  summaryCoverage: `The Selenium test cases were run against the live site https://lendly.live, using the team's demo accounts and test data created through the website itself. ${Object.keys(NOT_ON_HOSTED).length} cases cannot run automatically on a live site (they need real emails, real ID photos, a second renter account, or days to pass); they are listed under "Not run automatically on the live site", and most of them were tested by hand (see Manual test cases). The live-environment checks (security, speed, HTTPS, phone layout) were run as well.`,
  executionNote: `All test cases that can run automatically on the live site were executed (100%); ${Object.keys(NOT_ON_HOSTED).length} cases are listed under "Not run automatically on the live site".`,
  openSevere: 'One open item, H-06: a Railway setting (the storage bucket) still to be switched on; H-03 and H-07 fixed',
  verdict: 'All test cases passed: 151 of 151 automated (including the 19 new browser UI tests) and 12 of 12 manual. Release once the storage bucket is switched on in Railway (H-06); the fix is already in the code',

  environment: [
    ['Site under test', '`https://lendly.live` (production)'],
    ['Code version', 'Team\'s latest `main` (`7cdc0fe`, December 4, 2026: "fixing defect", adds storage-bucket support for uploads, on top of the redesigned interface `785d2cc`), pulled before testing'],
    ['Requirements baseline', 'Lendly Revised Requirements v2: FR-01 to FR-89, NFR-01 to NFR-26. The new test cases also cite FR-90 and NFR-28, which are not in v2; they are listed as given in the team’s expanded test-case file.'],
    ['Test cases', 'The team’s expanded test-case file (Lendly_Test_Cases_Expanded.xlsx): the earlier 132 automated cases plus 19 new browser UI cases (UI-01 to UI-20, without UI-11, which the team removed on December 4, 2026)'],
    ['Test scripts', 'Branch `qa/hosted-tests`: `tests/e2e/specs/` (test cases), `specs-hosted-full/` (test data setup and cleanup), `specs-hosted/` (live-environment checks)'],
    ['Tool', 'Selenium WebDriver protocol via WebdriverIO 10.1.0 + ChromeDriver 158, Mocha'],
    ['Browser / OS', 'Google Chrome 158.0.8127.91 (visible, maximized) on Windows 11, over a home internet connection'],
    ['Accounts', 'Admin account and two demo members from the team\'s demo seed (Sofia Santos as owner, Gabriel Santos as renter). Passwords are kept in a local file outside git.'],
    ['Test data', 'Created through the UI at the start of the run: an owner e-wallet, 16 QA listings tagged with the run code, and the rental scenarios (requests, agreements, payments, an active rental, and a booking kept in Payment Pending for UI-16 to UI-18). At the end the QA listings are paused so they leave the marketplace.'],
    ['Evidence', 'A full-screen screenshot after every test (taskbar clock visible)'],
  ],

  findingsLead: 'All test cases passed. On December 4, 2026, all 151 automated test cases passed on lendly.live on the redesigned interface, including the 19 new browser UI test cases (UI-01 to UI-20; UI-11 was removed by the team), and all 12 manual test cases passed in the earlier rounds. No test case failed. UI-07 was re-run once: in the full run it could not register its test Gmail because the December 3 run had already registered it; after that test account was closed, UI-07 passed. One item remains before real users: H-06, uploaded files are lost when the app is redeployed. The fix is already in the code (commit 7cdc0fe adds storage-bucket support); it only needs to be switched on in Railway. Listing photos uploaded on December 3 returned 404 after the December 4 deployment (Evidence EV-07), which shows the bucket is not active yet. Earlier fixes still stand: email (H-03) and the waitlist alert (H-07). Low observations that do not block release: O-02, O-03, O-04 and O-05 (emails show the sender name "${APP_NAME}").',
  findings: [
    ['H-06', 'Railway setting still needed: uploads are lost on redeploy until the storage bucket is switched on', 'Owner › Payment QR: the saved GCash QR image returns 404; every booking then shows "Ask the owner to enable their Payment QR before sending funds" and has no payment form. An earlier listing photo returns 404 (Evidence EV-02); an earlier rental shows a broken item photo (EV-03). Files uploaded today load normally.', 'Uploaded files stay available after a redeploy or a domain move', 'Uploaded files are stored on the server’s temporary disk and are lost every time the app is redeployed: files uploaded on November 24 were gone after the November 29 deployment (EV-04), files uploaded on November 29 were gone after the November 30 deployment (EV-05), files uploaded on November 30 were gone after the December 3 deployment (EV-06), and files uploaded on December 3 were gone after the December 4 deployment (EV-07), even though commit 7cdc0fe adds storage-bucket support. The bucket is probably not switched on in Railway yet (LENDLY_UPLOADS_DRIVER=s3 and the bucket variables in docs/railway-uploads.md). Renters cannot pay an owner until the owner uploads the QR again; listing photos, payment proofs and probably ID photos are also lost. The test owner’s QR was re-uploaded so the tests could run.', 'High'],
    ['H-07', 'FIXED (November 30): waitlist alert was not sent when booked dates became free', 'MT-17 then MT-18: a second renter joins the waitlist for booked dates; the first renter cancels.', '"Your waitlisted dates are available" arrives within about a minute', 'November 29: no alert in 5 minutes, because the Laravel scheduler did not run on the live server. The team fixed it in commit f85f456 (the scheduler now starts with the web app on Railway). November 30 re-test: the alert arrived about 30 seconds after the cancellation, exactly once, and the cart showed "Availability alert sent". MT-18 now passes.', 'Medium'],
    ['O-05', 'Lendly emails show the sender name "${APP_NAME}"', 'MT-11: Forgot password, then open the reset-code email in Gmail (full-size screenshot MT-11-2).', 'The email comes from "Lendly <no-reply@lendly.live>"', 'The email arrives and the code works, but the sender shows as "${APP_NAME} <no-reply@lendly.live>". The mail sender name on Railway is the unresolved placeholder from .env.example (MAIL_FROM_NAME="${APP_NAME}"), so every Lendly email shows it. This looks unprofessional and can make the email look like spam.', 'Low'],
    ['O-04', 'Owner dashboard no longer says that earnings exclude deposits', 'IT-41: owner dashboard, Total earnings card.', 'The card says deposits are not counted (FR-25), as before the redesign', 'The card now says "Net of refunds and adjustments" (before: "Excludes deposits and processing fees"). The calculation in the code is unchanged, so deposits are still left out; only the explanation is gone. IT-41 now checks the "Net rental earnings" section instead.', 'Low'],
    ['O-02', 'The name could not be read from a clear driver’s license', 'MT-15: submit a clear driver’s license as "School, work, or other photo ID".', 'The name read from the ID is shown to the admin', 'The admin view showed "Could not read a name automatically / Name unreadable", so the admin must read the name by hand. Approval still works.', 'Low'],
    ['O-03', 'ID review times are shown in UTC, not Philippine time', 'Admin › ID reviews: open a submission made at 5:21 PM Philippine time.', 'Times shown in Philippine time, like the rest of the site', 'The submission and review times show "Nov 29, 2026 9:22 AM" and "Reviewed … 9:23 AM" (8 hours behind, UTC). The member’s ID review page does the same: a submission at 10:04 AM showed "Submitted Nov 30, 2026 2:04 AM".', 'Low'],
    ['O-01', 'Map page once did not finish loading (November 24; not seen on November 29 or 30)', 'HSM-04, first attempt (Evidence OBS): the map was drawn, but the page’s "finished loading" signal did not come within 3 minutes.', 'The map page finishes loading within a few seconds', 'It happened once; the re-run passed in 4.6 seconds and the page loads in 1.4–2.9 s when fetched directly. Probably one slow map-tile request. Watch for it.', 'Low'],
  ],
  envNotes: [
    'Only two member accounts with passwords exist on the live site, so the renter also plays "renter 2" in tests where a second renter is not essential; cases that need two renters are covered by the manual tests.',
    'Suspending a member clears its ID approval (by design), so suspension (IT-28) is covered by the manual tests instead of the shared test accounts.',
    'The cancellation fee window is an admin setting (24 hours on the live site). The test booking for the fee case starts at 12:00 AM the next day, so it is always inside the window.',
    'The admin fee test (IT-54) changes the processing fee to 15% for about a minute and then restores the original rate (10%, confirmed afterwards by HIT-10).',
    'Payment references must be unique on the site (the app refuses a reference that was already used, which is correct). The tests now add the run code to every reference.',
    'All automated results come from one run on December 4, 2026 (11:18–11:49 AM), except UI-07, which was re-run at 12:00 PM: in the full run the site refused its test Gmail as already registered, because the December 3 run had registered it. That test account was closed (which frees the address) and UI-07 then passed. A new cleanup step now closes the account after each run, so the address can be reused. The manual tests were done on November 24, 29 and 30, 2026 and were not repeated on the new interface.',
    'UI-07 registers a new account with a Gmail address the tester created for this test (an address used on Lendly before is refused, and Gmail +tags count as the same address). The account is left at email verification. UI-04 to UI-06 and UI-08 use an unregistered address; the forms reject them before any account or email is created.',
    'Time-based rules were observed on the live site: an earlier QA rental (#22, Nov 10–11) shows "This rental is overdue by 14 days. Late fee so far: ₱6,300.00" (14 days × ₱450 daily rate), so the overdue status and late fee (FR-19, FR-79) work on lendly.live (Evidence EV-01). The page works this out when it is opened, so this does not show that the server scheduler runs (see H-07).',
    'For MT-14 to MT-19 the tester’s own email account was used as the second renter. Its name and personal details are blurred in the screenshots, and the ID photos are not included (the app deletes them after the admin’s decision). The MT-15 approval was a test approval: the issuer was not contacted, as stated in the review note. For the MT-18 re-test the tester’s ID was approved again the same way (MT-19 had cleared it).',
    'At the end of the run, the QA listings (names starting with the run code) were paused so they no longer show in the marketplace. Their bookings, reviews and messages stay as test evidence.',
  ],
  evidence: [
    ['evidence-live/EV-01-overdue-late-fee.png', 'EV-01: an earlier QA rental on lendly.live is Overdue by 14 days with a ₱6,300 late fee (FR-19, FR-79)'],
    ['evidence-live/EV-02-file-404.png', 'EV-02 (H-06): a listing photo uploaded before the move returns 404 Not Found'],
    ['evidence-live/EV-03-photo-missing.png', 'EV-03 (H-06): the same booking’s item photo is broken on the rental page'],
    ['evidence-live/EV-04-nov24-file-404.png', 'EV-04 (H-06): a listing photo uploaded on November 24 returns 404 after the November 29 deployment, so uploads are still lost on redeploy'],
    ['evidence-live/EV-05-nov29-file-404.png', 'EV-05 (H-06): a listing photo uploaded on November 29 returns 404 after the November 30 deployment, while photos uploaded on November 30 load (HTTP 200)'],
    ['evidence-live/EV-06-nov30-file-404.png', 'EV-06 (H-06): a listing photo uploaded on November 30 returns 404 after the December 3 deployment'],
    ['evidence-live/EV-07-dec3-file-404.png', 'EV-07 (H-06): a listing photo uploaded on December 3 returns 404 after the December 4 deployment, which added storage-bucket support (commit 7cdc0fe)'],
    ['evidence-live/OBS-map-timeout.png', 'OBS (O-01): first HSM-04 attempt — the map is drawn, but the page did not report "loaded" within 3 minutes'],
  ],
  recommendations: [
    ['Fix', [
      'O-05: set MAIL_FROM_NAME=Lendly in the Railway variables (Railway does not expand "${APP_NAME}"), redeploy, and send a test email.',
      'O-04: put the deposit note back on the Total earnings card, for example "Net of refunds and adjustments; deposits not included".',
      'O-02 / O-03: check the name reader on driver’s licenses, and show ID review times in Philippine time.',
      'H-06: switch on the storage bucket from commit 7cdc0fe on Railway (LENDLY_UPLOADS_DRIVER=s3 and the bucket variables, following docs/railway-uploads.md), then ask owners to re-upload their payment QR and listing photos.',
      'O-01: check the map page for a request that can hang (map tiles or the address lookup) and give it a timeout.',
    ]],
    ['Test next', [
      'Re-test after H-06 is fixed: upload a listing photo and a payment QR, redeploy, and check that both still load.',
      'Ask the team for one more demo member login so the two-renter cases (IT-06, IT-37, IT-56, IT-59) can run automatically.',
      'Re-check D-09 (default request times between 10:00 and 10:59 PM) at that hour.',
    ]],
  ],

  traceLead: 'Each functional requirement and the tests that verified it on the live site, plus the non-functional requirements checked by the live-environment tests.',
  modules: [...base.modules, ...hosted.modules.filter(([m]) => m.startsWith('Non-functional'))],
  notCovered: {
    'FR-02': 'MT-10 (manual)', 'FR-04': 'MT-11 (manual)', 'FR-58': 'MT-12 (manual)', 'FR-61': 'MT-13 (manual)',
    'FR-59': 'MT-14, MT-15 (manual)', 'FR-39': 'MT-15 (manual)',
    'FR-62': 'MT-19 (manual)', 'FR-70': 'MT-17 (manual)', 'FR-71': 'MT-18 (manual)',
    'FR-19': 'Observed on the live site: Evidence EV-01 (overdue rental)',
    'FR-79': 'Observed on the live site: Evidence EV-01 (late fee)',
    'FR-20': 'Time-based: needs days to pass and the scheduler',
    'FR-74': 'Time-based: needs the payment deadline to pass',
  },
  manualStatus: {
    'FR-02': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-04': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-58': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-61': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-59': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-39': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-62': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-70': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-71': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-19': { text: 'Pass (observed)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-79': { text: 'Pass (observed)', color: '1E7B34', fill: 'E8F5E9' },
  },
  manualHeading: 'Manual test cases (live site)',
  manualTable: true,
  manualLead: 'Cases that automation cannot do on a live site (real Gmail inbox, real ID photos, Google sign-in, a second renter) were tested by hand on the live site on November 24, 29 and 30, 2026, with full-screen screenshots (taskbar clock visible). Admin, owner and first-renter steps were driven by Selenium; the tester did the steps that need their own inbox, ID or Google account. All 12 passed (MT-18 failed on November 29 and passed on November 30 after the scheduler fix). Personal details are blurred.',
  manualTests: MANUAL,

  notRun: {
    heading: 'Not run automatically on the live site',
    lead: 'These test cases need real emails, real ID photos, a second renter account, or days to pass, so they cannot run automatically on a live site. The last column shows how each one was covered.',
    rows: Object.keys(NOT_ON_HOSTED).map((id) => [`**${id}** ${TITLES[id] || ''}`, REQS[id] || '—', WHY[id] || NOT_ON_HOSTED[id], coveredBy(id)]),
  },

  howToRun: {
    lead: 'Run from Git Bash in the project folder (Node and Chrome are needed). Put the live-site logins in `tests/e2e/.env.hosted` (not committed): `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_OWNER_EMAIL`, `E2E_OWNER_PASSWORD`, `E2E_RENTER_EMAIL`, `E2E_RENTER_PASSWORD`.',
    steps: [
      'Run the full suite on the live site: `npm run test:e2e:hosted:full`. Chrome opens visibly; do not use the computer during the run.',
      'To record the screen during the run, put `E2E_RECORD="C:\\path\\video.mp4"` in front of the command (FFmpeg must be installed).',
      'Rebuild this report from the last run: `node tests/e2e/report/build-report.cjs --content content-live.cjs --artifacts tests/e2e/artifacts-hosted-full`.',
    ],
    commands: ['npm run test:e2e:hosted:full', 'node tests/e2e/report/build-report.cjs --content content-live.cjs --artifacts tests/e2e/artifacts-hosted-full'],
    after: 'Screenshots are saved in `tests/e2e/artifacts-hosted-full/screens/`, one per test, named by test ID and result.',
  },
};
