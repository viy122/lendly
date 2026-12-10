// Written content of the full hosted-site QA report: the Selenium suite (unit, integration, system,
// smoke) run against the deployed site, plus the hosted-environment checks. Test rows, results,
// timestamps and screenshots come from the last run in artifacts-hosted-full/.
// Build: npm run test:e2e:hosted:full:report
const base = require('./content.cjs');
const hosted = require('./content-hosted.cjs');
const { NOT_ON_HOSTED } = require('../wdio.hosted-full.conf.cjs');
const MANUAL = require('./manual-hosted.cjs');
// Which hosted manual case stands in for each local-only automated case.
const MANUAL_FOR = {
  'UT-07': 'MT-12', 'IT-06': 'MT-16', 'IT-28': 'MT-20', 'IT-29': 'MT-11', 'IT-32': 'MT-13', 'IT-33': 'MT-14', 'IT-34': 'MT-19',
  'IT-37': 'MT-17', 'IT-56': 'MT-17', 'IT-59': 'MT-18', 'IT-64': 'MT-21', 'ST-01': 'MT-10', 'ST-02': 'MT-10', 'ST-03': 'MT-15',
};
const manualNote = (id) => {
  const m = MANUAL.find((x) => x.id === MANUAL_FOR[id]);
  return m ? `Local report; on the hosted site by hand: ${m.id} (${m.result})` : 'Local report';
};

const TITLES = {
  'UT-07': 'ID review form blocks submission without the ID photo, selfie and consent', 'IT-06': 'Approving one request auto-declines an overlapping request',
  'IT-29': 'Password reset with the emailed six-digit code', 'IT-32': 'A member without approved ID cannot publish a listing',
  'IT-33': 'Admin rejects an ID submission with a reason', 'IT-34': 'Changing the profile name clears ID approval',
  'IT-37': 'Renter joins the waitlist for booked dates', 'IT-43': 'Due Soon a day before the return date',
  'IT-44': 'Daily return reminder', 'IT-45': 'Overdue status and notices', 'IT-46': 'Late fee per overdue day',
  'IT-47': 'Unpaid reservation expires', 'IT-56': 'Renter 2 joins the waitlist for booked dates',
  'IT-59': 'Freed dates trigger one waitlist alert', 'IT-64': 'Member closes the account',
  'IT-28': 'Admin suspends an account and that user can no longer log in',
  'ST-01': 'Owner registers with Gmail and confirms the email', 'ST-02': 'Renter registers with Gmail and confirms the email',
  'ST-03': 'Admin approves both members\' ID reviews',
};
const REQS = {
  'UT-07': 'FR-58', 'IT-06': 'FR-12', 'IT-29': 'FR-04', 'IT-32': 'FR-61', 'IT-33': 'FR-60, FR-58', 'IT-34': 'FR-62', 'IT-37': 'FR-70',
  'IT-43': 'FR-19', 'IT-44': 'FR-20', 'IT-45': 'FR-19, FR-20', 'IT-46': 'FR-79', 'IT-47': 'FR-74', 'IT-56': 'FR-70', 'IT-59': 'FR-71',
  'IT-64': 'FR-88', 'IT-28': 'FR-26', 'ST-01': 'FR-01, FR-02', 'ST-02': 'FR-01, FR-02', 'ST-03': 'FR-39, FR-60, FR-61',
};

module.exports = {
  title: 'Lendly QA Test Report — Full Suite on the Hosted Site (Requirements v2)',
  tester: base.tester,

  levelDefs: [
    { prefix: 'UT', name: 'Unit testing', blurb: base.levels.UT },
    { prefix: 'IT', name: 'Integration testing', blurb: base.levels.IT },
    { prefix: 'ST', name: 'System testing (end-to-end)', blurb: 'One complete rental on the hosted site, from the owner wallet and a new listing to reviews, following the Requirements v2 process flow (the registration and ID steps ST-01 to ST-03 are local-only).' },
    { prefix: 'SM', name: 'Smoke tests', blurb: base.levels.SM },
    ...hosted.levelDefs.map((l) => ({ ...l, name: l.name.replace('(hosted)', '— hosted environment') })),
  ],

  summaryCoverage: `The same Selenium test cases as the local report were run against the hosted site, using the team's demo accounts and test data created through the website itself. ${Object.keys(NOT_ON_HOSTED).length} of the 110 local test cases cannot run on a hosted production site (they need the server's database or log file, real emails, real ID photos, or a second renter account); they are listed under "Not tested on the hosted site" and remain covered by the local report. The hosted-environment checks (security, speed, HTTPS, phone layout) were run as well, and the tester then ran 12 manual cases on the hosted site for the parts automation could not reach (see Manual test cases).`,
  executionNote: `All test cases that can run on a hosted site were executed (100%); ${Object.keys(NOT_ON_HOSTED).length} local-only cases are listed under "Not tested on the hosted site".`,
  openSevere: 'H-03 and H-04 (Severity 2): open',
  verdict: 'NO GO for real users until H-03 and H-04 are fixed',

  environment: [
    ['Site under test', '`https://lendly-production-7aeb.up.railway.app` (Railway, production)'],
    ['Code version', 'Team\'s latest `main` (`e8551c3`, November 7, 2026); test scripts updated for its new listing wizard and e-wallet page'],
    ['Requirements baseline', 'Lendly Revised Requirements v2: FR-01 to FR-89, NFR-01 to NFR-26'],
    ['Test scripts', 'Branch `qa/hosted-tests`: `tests/e2e/specs/` (same test cases as local), `specs-hosted-full/` (test data setup and cleanup), `specs-hosted/` (hosted-environment checks)'],
    ['Tool', 'Selenium WebDriver protocol via WebdriverIO 10 + ChromeDriver 156, Mocha'],
    ['Browser / OS', 'Google Chrome 156 (visible, maximized) on Windows 11, over a home internet connection'],
    ['Accounts', 'Admin account and two demo members from the team\'s hosted demo seed (Sofia Santos as owner, Gabriel Santos as renter). Passwords are kept in a local file outside git.'],
    ['Test data', 'Created through the UI at the start of the run: an owner e-wallet, 15 QA listings tagged with the run code, and the rental scenarios (requests, agreements, payments, an active rental). At the end the QA listings are paused so they leave the marketplace.'],
    ['Evidence', 'A full-screen screenshot after every test (taskbar clock visible) and a screen recording of the whole run'],
  ],

  findingsLead: 'The automated run found no Severity 1 or 2 defects, but the tester’s manual tests found two Severity 2 (High) defects that block new members on the hosted site: registration crashes and sends no email (H-03), and ID submission fails because face comparison is unavailable on the server (H-04). Existing ID-approved members can rent and list normally (the automated run passed). Status of the earlier local findings: D-06 (receipt time in UTC) is fixed; D-04 is fixed (IT-27); D-07 (intermittent Google sign-in error) was seen again once (9:05 PM, then the next attempt worked); the others were not re-checked on the hosted site.',
  findings: [
    ['H-03', 'Email does not work on the hosted site: registration crashes and no confirmation or reset email is sent', 'MT-10: register with a Gmail address › "Create my free account". MT-11: Forgot password with a Gmail address.', 'Account created and the confirmation email (or the six-digit reset code) arrives', 'Registration shows "500 | SERVER ERROR"; the account is created but no email ever arrives, so it stays unverified. Reset codes do not arrive either. As a result, new members can only join with Google, and Google-only members cannot set a password, so they cannot delete their account (MT-21). The hosted mail settings are not configured.', 'High'],
    ['H-04', 'ID submission fails on the hosted site: face comparison is unavailable', 'MT-15: member ticks consent, uploads a National ID front and a selfie, submits (9:30 PM).', 'Submission accepted with a similarity score for the admin to review', '"Face comparison is temporarily unavailable. Please try again later or contact support." The face-comparison runtime and models are not installed on the Railway server, so no new member can get an approved ID, and therefore cannot rent or list (FR-58 to FR-61).', 'High'],
    ['H-05', 'Suspended member signing in with Google gets a generic error', 'MT-20: admin suspends a Google member, who then signs in with Google.', '"Your account has been suspended." (as for password logins)', '"Google sign-in could not be completed. Please try again or use your password." The login is correctly refused, but the member is not told why and is pointed to a password they do not have.', 'Low'],
    ['H-02', 'Cancellation time is shown in UTC, 8 hours behind Philippine time', 'IT-18: renter cancels a booking 10 days ahead, then reads the cancellation note (IT-18 screenshot: "Cancelled Nov 07, 2026 at 12:06 PM" while the taskbar clock shows 8:06 PM).', 'Cancellation time in Philippine time, like the receipt’s "Paid on … (Philippine time)" line on the same page', 'The cancellation timestamp on the renter’s rental page is printed without converting to Asia/Manila, so it reads 8 hours early (same kind of issue as the fixed D-06)', 'Medium'],
    ...hosted.findings,
  ],
  envNotes: [
    'Only two member accounts with passwords exist on the hosted site, so the renter also plays "renter 2" in tests where a second renter is not essential; tests that truly need two renters are listed as not run.',
    'Suspending a member clears its ID approval (by design in the app), so the suspension test (IT-28) was not run on the hosted site: it would have removed the test renter’s ID approval permanently. This was found in a practice run on a local copy of the hosted data, before the hosted run.',
    'The cancellation fee window is an admin setting (24 hours on the hosted site). The test booking for the fee case starts at 12:00 AM the next day, so it is always inside the window.',
    'The admin fee test (IT-54) changes the processing fee to 15% for about a minute and then restores the original rate (10%, confirmed afterwards by HIT-10).',
    'Wrong-password tests use spare demo members (hosted.demo61 and hosted.demo62); IT-30 locks hosted.demo62 for 15 minutes, as intended.',
    'At the end of the run, the QA listings (names starting with the run code) were paused so they no longer show in the marketplace. Their bookings, reviews and messages stay as test evidence. The "QA Garden Tools" category created by IT-52 remains.',
    'Five hosted-environment checks (HUT-07, HIT-06, HST-01 to HST-03) were skipped in the main run by a filter mistake and were run right after it, on the same site (same day, screenshots and recording parts 2 and 3).',
  ],
  recommendations: [
    ['Fix', [
      'H-03 (first): configure email on the hosted site (SMTP or a mail service in the Railway variables), then fix the 500 error on registration so that a mail failure cannot crash the form.',
      'H-04: install the face-comparison runtime and models on the Railway server (as in docs/identity-verification.md), or let submissions go to admin review with the score marked unavailable.',
      'H-05: show the suspension notice on the Google sign-in path too.',
      'H-02: show the cancellation time in Philippine time (convert cancelled_at to Asia/Manila, as already done for paid_at).',
      ...hosted.recommendations[0][1],
    ]],
    ['Test next', [
      'Ask the team for one more demo member login (for example hosted.demo1) so the two-renter tests (IT-06, IT-37, IT-56, IT-59) can also run on the hosted site.',
      'After H-03 and H-04 are fixed, repeat MT-10 to MT-21 on the hosted site (registration, password reset, ID submission and approval, two-renter tests, account closure).',
      'Confirm that the scheduler runs the overdue, reminder and waitlist jobs on its own on the hosted site.',
      'Re-check D-09 (default request times between 10:00 and 10:59 PM) on the hosted site at that hour.',
    ]],
  ],

  traceLead: 'Each functional requirement and the automated tests that verified it on the hosted site, plus the non-functional requirements checked by the hosted-environment tests.',
  modules: [...base.modules, ...hosted.modules.filter(([m]) => m.startsWith('Non-functional'))],
  // Test cases column for requirements without a hosted automated test.
  notCovered: {
    'FR-02': 'MT-10 (manual)', 'FR-04': 'MT-11 (manual)', 'FR-58': 'MT-12 (manual)', 'FR-59': 'MT-15 (manual)',
    'FR-39': 'MT-15 (manual): blocked by H-04', 'FR-61': 'MT-13 (manual)', 'FR-62': 'MT-19 (manual)',
    'FR-70': 'MT-17 (manual)', 'FR-71': 'MT-18 (manual)',
    // Time-based rules: days must pass (or rental dates moved in the database) before they apply.
    'FR-19': 'Time-based: not run on the hosted site (needs days to pass); passed locally (IT-43, IT-45)',
    'FR-20': 'Time-based: not run on the hosted site (needs days to pass and the scheduler); passed locally (IT-44, IT-45)',
    'FR-74': 'Time-based: not run on the hosted site (needs the payment deadline to pass); passed locally (IT-47)',
    'FR-79': 'Time-based: not run on the hosted site (needs overdue days); passed locally (IT-46)',
  },
  manualStatus: {
    'FR-02': { text: 'Fail (manual)', color: 'C00000', fill: 'FDECEA' },
    'FR-04': { text: 'Fail (manual)', color: 'C00000', fill: 'FDECEA' },
    'FR-58': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-39': { text: 'Blocked (manual)', fill: 'F2F2F2' },
    'FR-59': { text: 'Fail (manual)', color: 'C00000', fill: 'FDECEA' },
    'FR-61': { text: 'Pass (manual)', color: '1E7B34', fill: 'E8F5E9' },
    'FR-62': { text: 'Blocked (manual)', fill: 'F2F2F2' },
    'FR-70': { text: 'Blocked (manual)', fill: 'F2F2F2' },
    'FR-71': { text: 'Blocked (manual)', fill: 'F2F2F2' },
  },
  manualHeading: 'Manual test cases (hosted site)',
  manualTable: true,
  manualLead: 'The tester ran the cases the automated hosted run could not cover by hand on the hosted site on November 7, 2026, with full-screen screenshots (taskbar clock visible). The new member used for MT-12 to MT-20 signed in with Google, because email registration does not work on the hosted site (MT-10).',
  manualTests: require('./manual-hosted.cjs'),

  notRun: {
    heading: 'Not tested on the hosted site',
    lead: 'These test cases from the local suite were not run against the hosted production site. They passed in the local test cycle.',
    rows: Object.entries(NOT_ON_HOSTED).map(([id, why]) => [`**${id}** ${TITLES[id] || ''}`, REQS[id] || '—', why.charAt(0).toUpperCase() + why.slice(1), manualNote(id)]),
  },

  howToRun: {
    lead: 'Run from Git Bash in the project folder (Node and Chrome are needed). Put the hosted logins in `tests/e2e/.env.hosted` (not committed): `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_OWNER_EMAIL`, `E2E_OWNER_PASSWORD`, `E2E_RENTER_EMAIL`, `E2E_RENTER_PASSWORD`.',
    steps: [
      'Run the full suite on the hosted site: `npm run test:e2e:hosted:full`. Chrome opens visibly; do not use the computer during the run.',
      'To record the screen during the run, put `E2E_RECORD="C:\\path\\video.mp4"` in front of the command (FFmpeg must be installed).',
      'Rebuild this report from the last run: `npm run test:e2e:hosted:full:report`.',
    ],
    commands: ['npm run test:e2e:hosted:full', 'npm run test:e2e:hosted:full:report'],
    after: 'Screenshots are saved in `tests/e2e/artifacts-hosted-full/screens/`, one per test, named by test ID and result.',
  },
};
