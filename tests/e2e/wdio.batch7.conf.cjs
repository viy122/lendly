// WebDriverIO config for batch 7 of the expanded test cases on the live site (lendly.live): admin listing
// moderation, transactions and payment settings (no setup of its own). Results go to artifacts-batch7/. Usage: npx wdio run tests/e2e/wdio.batch7.conf.cjs
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch7');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [[
    path.join(__dirname, 'specs-batch7', 'batch7.e2e.cjs'),
  ]],
  mochaOpts: { ...config.mochaOpts, timeout: 10800000 },
};
