// WebDriverIO config for batch 4 of the expanded test cases on the live site (lendly.live): rental
// requests, cart and waitlist, and payments. Its own setup (00-setup) runs first in the same worker.
// Results go to artifacts-batch4/. Usage: npx wdio run tests/e2e/wdio.batch4.conf.cjs
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch4');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [[
    path.join(__dirname, 'specs-batch4', '00-setup.e2e.cjs'),
    path.join(__dirname, 'specs-batch4', 'batch4.e2e.cjs'),
  ]],
  mochaOpts: { ...config.mochaOpts, timeout: 1800000 },
};
