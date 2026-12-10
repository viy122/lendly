// Written content of the hosted (deployed site) QA report. Test-case rows, results, timestamps and
// screenshots come from the last hosted run (artifacts-hosted/); the rest is maintained here.
// Build: npm run test:e2e:hosted:report
module.exports = {
  title: 'Lendly QA Test Report — Hosted Site (Requirements v2)',
  tester: 'Andre Cachola (QA / Tester)',

  levelDefs: [
    { prefix: 'HUT', name: 'Unit testing (hosted)', blurb: 'Forms and widgets on the deployed site and their validation messages. All inputs are rejected by validation, so nothing is saved.' },
    { prefix: 'HIT', name: 'Integration testing (hosted)', blurb: 'Modules working with the hosted database, login sessions and Google configuration: access control, Google sign-in hand-off and the admin module (view only).' },
    { prefix: 'HST', name: 'System testing (hosted)', blurb: 'Checks that only matter once the app is deployed: security settings, error pages, speed over the internet, HTTPS-only files, phone layout, browser location and data consistency.' },
    { prefix: 'HSM', name: 'Smoke tests (hosted)', blurb: 'The deployed site is up, uses HTTPS, and its main public pages open.' },
  ],

  summaryCoverage: 'The site was tested as it runs on the internet, without changing other users\' data: the tests only open pages, submit forms that validation rejects, and view the admin pages. The complete rental flow (listing, request, agreement, payment, pickup, return, reviews) was not repeated on the hosted site, because only an admin test account was available and the site has no listings yet (see "Not tested on the hosted site"). That flow passed in the local test cycle (110 of 110 tests, November 3, 2026).',
  executionNote: 'All hosted test cases were executed (100%).',
  openSevere: 'None found',

  environment: [
    ['Site under test', '`https://lendly-production-7aeb.up.railway.app` (Railway, production)'],
    ['Deployed version', 'Assumed to be the team\'s latest `main` (`4eabc6e`, which includes the fixes for D-04 and D-09 from the local report); the team has not confirmed the deployed commit'],
    ['Requirements baseline', 'Lendly Revised Requirements v2: FR-01 to FR-89, NFR-01 to NFR-26'],
    ['Test scripts', 'Branch `qa/hosted-tests`, folder `tests/e2e/specs-hosted/` (separate from the local suite)'],
    ['Tool', 'Selenium WebDriver protocol via WebdriverIO 10 + ChromeDriver 156, Mocha'],
    ['Browser / OS', 'Google Chrome 156 (visible, maximized) on Windows 11, over a home internet connection'],
    ['Test account', 'One admin account provided by the team (password kept in a local file outside git). No owner or renter test accounts with a password were available.'],
    ['Hosted data at test time', '2 users (the admin and one member account the tester created through Google sign-in), 0 listings, 0 rentals'],
    ['Data safety', 'View-only: no approvals, rejections, suspensions, setting changes, listings, rentals or messages were created. Failed-login checks used a random address that has no account, so no real account could be locked.'],
    ['Evidence', 'A full-screen screenshot after every test, including the Windows taskbar clock'],
  ],

  findingsLead: 'No Severity 1 or 2 defects were found on the hosted site. One low-severity finding (H-01) needs the developers\' attention. The findings from the local report (D-01 to D-09) still apply unless the team has fixed them; D-04 and D-09 were reportedly fixed in `4eabc6e` but could not be re-tested here because that needs rentals and listings.',
  findings: [
    ['H-01', 'Hosted site does not send the standard browser security headers', 'HST-10: request `/login` and read the response headers (also seen with curl).', '`Strict-Transport-Security`, `X-Frame-Options` (or CSP frame-ancestors) and `X-Content-Type-Options` are sent; the PHP version is hidden', 'All three headers are missing and `X-Powered-By: PHP/8.2.35` is shown. HTTPS itself works and http:// redirects to https:// (HSM-02), but without HSTS the browser does not remember to use HTTPS, and without framing protection the pages can be embedded in another site (clickjacking).', 'Low'],
  ],
  envNotes: [
    'The demo accounts used locally (admin@tala.test, owner@tala.test, renter@tala.test) do not exist on the hosted site, which is correct for a production database.',
    'The hosted database has no listings yet, so search, map pins, listing pages and the rental flow had nothing to show. Search and map were tested for their empty state and responsiveness only.',
    'Google sign-in was checked up to Google\'s own sign-in page (HIT-04): the site sends users to Google with its own https address as the return address, so the Google Cloud settings match the hosted domain. Completing the sign-in needs a real Google account and was done by hand by the tester (the member account above).',
    'The local suite\'s data preparation (seeding a throwaway database, moving rental dates, reading emails from the local log) cannot run against a hosted production database, so the hosted suite is a separate, view-only set of tests.',
    'The phone-width test (HST-06) checks the layout at 390 px inside the test; the screenshot is taken after the browser is maximized again.',
  ],

  recommendations: [
    ['Fix', [
      'H-01: add the security headers on the hosted site (for example a small Laravel middleware, or the web server settings): `Strict-Transport-Security: max-age=31536000`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`; set `expose_php = Off` so the PHP version is hidden.',
    ]],
    ['Test next', [
      'Create test accounts on the hosted site (one owner and one renter with email and password, IDs approved, owner payment QR set up) and one test listing, so the full rental flow can be run once on the hosted site and then cleaned up.',
      'Better: set up a separate staging copy on Railway with its own database and run the full local suite (110 tests) against it.',
      'On the hosted site, confirm real email delivery (verification and password reset), that the scheduler runs the overdue and reminder jobs on its own, and that times show in Philippine time (D-06).',
      'Re-test D-04 and D-09 once listings and rentals exist.',
    ]],
  ],

  traceLead: 'The requirements checked on the hosted site and the hosted tests that verify them. Requirements not listed here were not repeated on the hosted site; they are covered by the local test report (110 automated tests and the manual tests).',
  modules: [
    ['User Registration & Login', ['FR-01', 'FR-03', 'FR-55', 'FR-56', 'FR-57']],
    ['Item Search & Browsing', ['FR-09']],
    ['Map & Nearby Item Search', ['FR-48', 'FR-49']],
    ['Admin Management', ['FR-26', 'FR-27', 'FR-28', 'FR-89']],
    ['Reports & Disputes', ['FR-30', 'FR-80']],
    ['Messaging', ['FR-31', 'FR-33']],
    ['User Profile Management', ['FR-38']],
    ['Identity Review', ['FR-60']],
    ['Dashboards & Record Controls', ['FR-85', 'FR-86']],
    ['Notifications', ['FR-87']],
    ['Non-functional: reliability and performance', ['NFR-03', 'NFR-04', 'NFR-05']],
    ['Non-functional: security and privacy', ['NFR-06', 'NFR-07', 'NFR-08', 'NFR-22']],
    ['Non-functional: usability and portability', ['NFR-10', 'NFR-15', 'NFR-17']],
  ],
  notCovered: {},

  notRun: {
    heading: 'Not tested on the hosted site',
    lead: 'These parts need owner and renter accounts with passwords, listings, or actions that change real data. They were not run on the production site and remain covered by the local test cycle.',
    rows: [
      ['Item listing & management', 'FR-05 to FR-08, FR-47, FR-63 to FR-67', 'No owner test account; publishing would add a real listing', 'Local report (UT, IT, ST-05)'],
      ['Rental request, agreement, booking', 'FR-10 to FR-15, FR-40, FR-68 to FR-71', 'Needs an owner, a renter and a listing', 'Local report (IT, ST)'],
      ['Payments, pickup, return, deposit', 'FR-16 to FR-22, FR-41 to FR-44, FR-72 to FR-82', 'Needs a rental; time-based rules need moving dates in the database', 'Local report (IT-43 to IT-47, ST)'],
      ['Reviews, history, earnings, cancellation', 'FR-23 to FR-25, FR-34 to FR-37, FR-45, FR-83, FR-84', 'Needs completed or cancelled rentals', 'Local report (IT, ST)'],
      ['Admin actions', 'FR-26 (suspend), FR-27 (remove), FR-28 (notes, cancel), FR-60/61 (approve or reject IDs), FR-89 (change fees)', 'Would change real accounts, listings or settings; only viewed here', 'Local report (IT-24 to IT-27, IT-35, IT-55)'],
      ['Email delivery', 'FR-02, FR-57 (reset code), FR-39', 'Would send real emails; locally they were read from the log', 'Local report (IT-29, ST-01); hosted: by hand'],
      ['Login lockout', 'FR-57', 'Would lock a real account for 15 minutes', 'Local report (IT-30)'],
      ['Google sign-in (complete)', 'FR-55', 'Google blocks automated browsers; needs a real account', 'Manual MT-01 (local); tester signed in by hand on the hosted site'],
      ['Face comparison', 'FR-59', 'Needs real ID and selfie photos', 'Manual MT-02 (local)'],
    ],
  },

  howToRun: {
    lead: 'Run from Git Bash in the project folder (Node and Chrome are needed; PHP and MySQL are not, because the site is on the internet). Put the admin test login in `tests/e2e/.env.hosted` (this file is not committed):',
    steps: [
      'One-time setup: `npm install`, then create `tests/e2e/.env.hosted` with `E2E_ADMIN_EMAIL=...` and `E2E_ADMIN_PASSWORD=...`.',
      'Run the hosted tests: `npm run test:e2e:hosted`. Chrome opens visibly; avoid using the computer during the run, because every screenshot captures the whole screen.',
      'Another address (for example a staging site): put `E2E_BASE_URL=https://...` in front of the command.',
      'Rebuild this report from the last hosted run: `npm run test:e2e:hosted:report`.',
    ],
    commands: [
      'npm run test:e2e:hosted',
      'npm run test:e2e:hosted:report',
    ],
    after: 'Each run prints ✓/✖ per test in the terminal and saves one full-screen screenshot per test in `tests/e2e/artifacts-hosted/screens/`.',
  },
};
