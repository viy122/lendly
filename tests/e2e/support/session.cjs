// Login/session helpers and fixture ids shared by the component and module specs.
// Fixtures come from <artifacts>/fixtures.json: written by fixtures/seed.php for the local test
// database, or by specs-hosted-full/00-setup.e2e.cjs (through the UI) for the hosted site. Hosted
// fixtures also carry each account's password and the admin login.
const fs = require('fs');
const path = require('path');
const LoginPage = require('../pages/LoginPage.cjs');
const a = require('./actions.cjs');

const PASSWORD = 'password';
const ARTIFACTS = process.env.E2E_ARTIFACTS || path.join(__dirname, '..', 'artifacts');

let cached;
function fixtures() {
  if (!cached) cached = JSON.parse(fs.readFileSync(path.join(ARTIFACTS, 'fixtures.json'), 'utf8'));
  return cached;
}

// Local fixture accounts all use "password"; hosted accounts have their own.
function passwordFor(email) {
  try {
    return (fixtures().passwords || {})[email] || PASSWORD;
  } catch {
    return PASSWORD;
  }
}

function adminLogin() {
  try {
    const admin = fixtures().admin;
    if (admin) return admin;
  } catch {
    // No fixtures yet (smoke runs).
  }
  return { email: process.env.E2E_ADMIN_EMAIL || 'admin@tala.test', password: process.env.E2E_ADMIN_PASSWORD || PASSWORD };
}

async function freshSession() {
  // Cookies can only be cleared for the domain currently loaded.
  await browser.url('/');
  await browser.deleteCookies();
  await browser.url('/');
}

// iface: 'owner' | 'renter' for members; omit for admin.
async function loginAs(email, iface, password = passwordFor(email)) {
  await LoginPage.open();
  await LoginPage.loginAs(email, password);
  if (iface) {
    await a.scrollClick(`[wire\\:click="chooseInterface('${iface}')"]`);
    await a.waitForUrl(new RegExp(`/${iface}/dashboard`));
  } else {
    await a.waitForUrl(/\/(admin\/)?dashboard/);
  }
  await a.assertNoServerError();
}

const asAdmin = () => loginAs(adminLogin().email, undefined, adminLogin().password);

module.exports = { PASSWORD, ARTIFACTS, fixtures, passwordFor, adminLogin, freshSession, loginAs, asAdmin };
