// WebDriverIO config for batch 6 of the expanded test cases on the live site (lendly.live): ratings,
// public profiles, item reviews, messages and notifications. Its own setup (00-setup) runs first in
// the same worker. Results go to artifacts-batch6/. Usage: npx wdio run tests/e2e/wdio.batch6.conf.cjs
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch6');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [[
    path.join(__dirname, 'specs-batch6', '00-setup.e2e.cjs'),
    path.join(__dirname, 'specs-batch6', 'batch6.e2e.cjs'),
  ]],
  mochaOpts: { ...config.mochaOpts, timeout: 10800000 },
};
