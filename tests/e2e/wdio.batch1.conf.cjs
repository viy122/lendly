// WebDriverIO config for batch 1 of the expanded test cases on the live site (lendly.live): its own
// setup (00-setup), then the batch 1 tests. Results and screenshots go to artifacts-batch1/.
// Usage: npx wdio run tests/e2e/wdio.batch1.conf.cjs   (logins in tests/e2e/.env.hosted)
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch1');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [[
    path.join(__dirname, 'specs-batch1', '00-setup.e2e.cjs'),
    path.join(__dirname, 'specs-batch1', 'batch1.e2e.cjs'),
  ]],
  mochaOpts: { ...config.mochaOpts, timeout: 900000 },
};
