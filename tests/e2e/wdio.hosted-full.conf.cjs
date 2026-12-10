// WebDriverIO config for the full Selenium suite on the hosted site. It first creates the test data
// through the UI with the hosted demo accounts (specs-hosted-full/00-setup), then runs the same
// unit, integration, system and smoke specs as the local suite, followed by the hosted-environment
// checks (specs-hosted/). Results go to artifacts-hosted-full/.
// Usage: npm run test:e2e:hosted:full   (logins in tests/e2e/.env.hosted)
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-hosted-full');
const { config } = require('./wdio.hosted.conf.cjs');

// SM-05 logs in with a member account.
process.env.E2E_MEMBER_EMAIL = process.env.E2E_MEMBER_EMAIL || process.env.E2E_OWNER_EMAIL;
process.env.E2E_MEMBER_PASSWORD = process.env.E2E_MEMBER_PASSWORD || process.env.E2E_OWNER_PASSWORD;

// Test cases that cannot run against a hosted production site, with the reason (also listed in
// the report): they need the server's database or log file, real emails, real ID photos, or a
// second renter account.
const NOT_ON_HOSTED = {
  'UT-07': 'needs a member without an approved ID',
  'IT-06': 'needs a second renter account',
  'IT-28': 'suspending a member also removes its ID approval, which cannot be restored without real ID photos',
  'IT-29': 'reads the reset code from the server log; on the hosted site it is emailed',
  'IT-32': 'needs a member without an approved ID',
  'IT-33': 'needs a pending ID submission with real photos',
  'IT-34': 'would remove the test renter\'s ID approval',
  'IT-37': 'needs a second renter account',
  'IT-43': 'moves rental dates in the database', 'IT-44': 'moves rental dates in the database',
  'IT-45': 'moves rental dates in the database', 'IT-46': 'moves rental dates in the database',
  'IT-47': 'moves rental dates in the database',
  'IT-56': 'needs a second renter account', 'IT-59': 'needs a second renter account and the server scheduler',
  'IT-64': 'would close a test account',
  'ST-01': 'registration needs the emailed confirmation link', 'ST-02': 'registration needs the emailed confirmation link',
  'ST-03': 'needs ID submissions with real photos',
};

const local = ['component', 'module', 'features', 'extra', 'full-cycle', 'ui'].map((n) => path.join(__dirname, 'specs', `${n}.e2e.cjs`));
exports.NOT_ON_HOSTED = NOT_ON_HOSTED;
exports.config = {
  ...config,
  specs: [
    path.join(__dirname, 'specs-hosted-full', '00-setup.e2e.cjs'),
    ...local,
    path.join(__dirname, 'specs', 'smoke.*.e2e.cjs'),
    ...config.specs,
    path.join(__dirname, 'specs-hosted-full', '99-cleanup.e2e.cjs'),
  ],
  // \b keeps "UT-07" from also matching the hosted check "HUT-07".
  mochaOpts: { ...config.mochaOpts, timeout: 600000, grep: `\\b(${Object.keys(NOT_ON_HOSTED).join('|')}) `, invert: true },
};
