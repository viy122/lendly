// WebDriverIO config for the hosted (deployed) Lendly site. Same browser, screenshots and result
// log as wdio.conf.cjs, but it runs only the hosted specs, which never change other users' data:
// they view pages and use the seeded demo accounts. Results go to artifacts-hosted/.
// Usage: npm run test:e2e:hosted   (E2E_BASE_URL overrides the site address)
const fs = require('fs');
const path = require('path');

// Test logins for the hosted site live in tests/e2e/.env.hosted (git-ignored), e.g.
// E2E_ADMIN_EMAIL=... and E2E_ADMIN_PASSWORD=... ; real environment variables win.
const envFile = path.join(__dirname, '.env.hosted');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

process.env.E2E_ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, 'artifacts-hosted');
process.env.E2E_BASE_URL = process.env.E2E_BASE_URL || 'https://lendly.live';

const { config } = require('./wdio.conf.cjs');

exports.config = {
  ...config,
  specs: ['hosted-smoke', 'hosted-component', 'hosted-module', 'hosted-system'].map((name) => path.join(__dirname, 'specs-hosted', `${name}.e2e.cjs`)),
  // The internet adds latency compared with the local test server.
  waitforTimeout: 20000,
};
