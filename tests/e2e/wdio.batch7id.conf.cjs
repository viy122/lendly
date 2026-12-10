// WebDriverIO config for batch 7 of the expanded test cases on the live site (lendly.live): identity review and IT-17,
// with the disposable Gmail (sign-up, then the tester verifies the email). Results go to artifacts-batch7-identity/. Usage: npx wdio run tests/e2e/wdio.batch7id.conf.cjs
const path = require('path');

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-batch7-identity');
const { config } = require('./wdio.hosted.conf.cjs');

exports.config = {
  ...config,
  specs: [[
    path.join(__dirname, 'specs-batch7', 'identity.e2e.cjs'),
  ]],
  mochaOpts: { ...config.mochaOpts, timeout: 10800000 },
};
