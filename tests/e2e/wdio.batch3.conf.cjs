// WebDriverIO config for batch 3 of the expanded test cases on the live site (lendly.live): owner
// listing wizard, listing photos, custom categories and owner wallets. Results go to artifacts-batch3/.
// Usage: npx wdio run tests/e2e/wdio.batch3.conf.cjs   (logins in tests/e2e/.env.hosted)
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch3');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [path.join(__dirname, 'specs-batch3', 'batch3.e2e.cjs')],
  mochaOpts: { ...config.mochaOpts, timeout: 900000 },
};
