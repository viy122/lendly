// WebDriverIO config for batch 2 of the expanded test cases on the live site (lendly.live):
// registration, password recovery and profile settings. Results go to artifacts-batch2/.
// Usage: npx wdio run tests/e2e/wdio.batch2.conf.cjs   (logins in tests/e2e/.env.hosted)
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch2');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [path.join(__dirname, 'specs-batch2', 'batch2.e2e.cjs')],
  mochaOpts: { ...config.mochaOpts, timeout: 900000 },
};
