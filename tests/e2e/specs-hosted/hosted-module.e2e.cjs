// Hosted integration tests: modules working together on the deployed site, with the real hosted
// database, email settings and Google configuration. Uses only the admin account given for
// testing (E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD) and only views pages: no approvals, rejections,
// suspensions or setting changes are made.
const assert = require('assert');
const a = require('../support/actions.cjs');
const { freshSession } = require('../support/session.cjs');
const LoginPage = require('../pages/LoginPage.cjs');

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const host = () => new URL(browser.options.baseUrl).host;

async function loginAdmin() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD (tests/e2e/.env.hosted)');
  await LoginPage.open();
  await LoginPage.loginAs(ADMIN_EMAIL, ADMIN_PASSWORD);
  await a.waitForUrl(/\/admin\/dashboard/);
  await a.assertNoServerError();
}

// Opens an admin list page and checks its heading, search box and status filter.
async function checkAdminList(url, heading, searchLabel) {
  await browser.url(url);
  await a.waitForText(heading);
  await a.assertNoServerError();
  const search = await $(`[aria-label="${searchLabel}"] input[type="search"], input[type="search"]`);
  await search.waitForDisplayed();
  assert.ok(await $('[aria-label="Filter records"] select, select[aria-label="Filter records"]').isExisting(), `${url}: no status filter`);
}

describe('Hosted integration tests', () => {
  describe('Access control', () => {
    it('HIT-01 a guest opening the dashboard is sent to the login page (FR-03, NFR-07)', async () => {
      await freshSession();
      await browser.url('/dashboard');
      await a.waitForUrl(/\/login$/);
    });

    it('HIT-02 a guest opening an admin page is sent to the login page (FR-26, NFR-07)', async () => {
      await browser.url('/admin/identity-submissions');
      await a.waitForUrl(/\/login$/);
    });

    it('HIT-03 a guest cannot open a private ID document (NFR-22)', async () => {
      await browser.url('/identity/documents/1/front');
      const url = await browser.getUrl();
      const text = await a.pageText();
      assert.ok(/\/login$/.test(url) || /403|404|Forbidden|Not Found/i.test(text), `document reachable as guest: ${url}`);
      // A served document would open as a bare image (or PDF) instead of an HTML page.
      assert.ok(await browser.execute(() => document.contentType === 'text/html'), 'a document file was served to a guest');
    });
  });

  describe('Google sign-in on the hosted domain', () => {
    it('HIT-04 "Continue with Google" opens Google with this site as the return address (FR-55)', async () => {
      await LoginPage.open();
      await a.scrollClick('[wire\\:click="startGoogleSignIn"]');
      await a.waitForUrl(/accounts\.google\.com/, 30000);
      const url = new URL(await browser.getUrl());
      // Google may wrap the original request; look for redirect_uri anywhere in the address.
      const decoded = decodeURIComponent(decodeURIComponent(url.href));
      const redirect = (decoded.match(/redirect_uri=([^&]+)/) || [])[1] || '';
      assert.ok(redirect.includes(host()) && redirect.startsWith('https://'), `Google return address is "${redirect}", expected https://${host()}/...`);
      assert.ok(!/Error 400|invalid_request|redirect_uri_mismatch/i.test(await a.pageText()), 'Google rejected the request');
    });
  });

  describe('Admin module (view only)', () => {
    it('HIT-05 admin logs in and lands on the admin dashboard with platform totals (FR-03, FR-26, FR-85)', async () => {
      await freshSession();
      await loginAdmin();
      for (const label of ['Total users', 'Active listings', 'Active rentals', 'Open disputes']) await a.waitForTextI(label);
    });

    it('HIT-06 ID reviews list opens with search and status filter (FR-60, FR-86)', async () => {
      await checkAdminList('/admin/identity-submissions', 'ID reviews', 'ID review controls');
    });

    it('HIT-07 listing moderation page opens with its status tabs (FR-27, FR-86)', async () => {
      await browser.url('/admin/listings');
      await a.waitForText('Review pending listings and moderate published ones.');
      for (const tab of ['Pending', 'Published', 'Rejected']) await a.waitForText(tab);
      await a.assertNoServerError();
    });

    it('HIT-08 transactions page opens with status filters and the total value (FR-28, FR-86)', async () => {
      await browser.url('/admin/rentals');
      await a.waitForText('All rental bookings on the platform');
      await a.waitForText('Total transaction value');
      await a.assertNoServerError();
    });

    it('HIT-09 disputes and damage reports pages open (FR-30, FR-80)', async () => {
      await browser.url('/admin/disputes');
      await a.waitForText('Review and resolve disputes');
      await a.assertNoServerError();
      await browser.url('/admin/damage-reports');
      await a.waitForText('Review damage claims filed by owners.');
      await a.assertNoServerError();
    });

    it('HIT-10 payment settings show the fee rules (processing and cancellation fee) without changing them (FR-89)', async () => {
      await browser.url('/admin/payment-settings');
      const rates = {};
      for (const id of ['processing-rate', 'cancellation-rate']) {
        await (await $(`#${id}`)).waitForDisplayed();
        rates[id] = await (await $(`#${id}`)).getValue();
      }
      assert.ok(Object.values(rates).every((v) => v !== '' && !Number.isNaN(Number(v))), `fee rules not shown: ${JSON.stringify(rates)}`);
      console.log(`      fee rules on hosted: ${JSON.stringify(rates)}`);
    });

    it('HIT-11 admin search with no match shows the empty state (FR-86)', async () => {
      await browser.url('/admin/rentals');
      await a.type('input[type="search"]', 'zzqx-no-such-record');
      await a.waitForText('No transactions found');
    });

    it('HIT-12 notifications page opens with its filters (FR-87)', async () => {
      await browser.url('/notifications');
      await a.waitForText('Recent activity and updates for your account.');
      await a.waitForText('All Categories');
      await a.assertNoServerError();
    });

    it('HIT-13 messages page opens (FR-31, FR-33)', async () => {
      await browser.url('/messages');
      await a.waitForText('Chats');
      await a.assertNoServerError();
    });

    it('HIT-14 profile page shows the signed-in admin and the password-change form (FR-38)', async () => {
      await browser.url('/profile');
      await a.waitForText(ADMIN_EMAIL);
      await (await $('#update_password_current_password')).waitForExist();
      assert.strictEqual(await (await $('#email')).getValue(), ADMIN_EMAIL);
    });

    it('HIT-15 admin cannot open the member (renter) area (NFR-07)', async () => {
      await browser.url('/renter/dashboard');
      await browser.pause(1500);
      const url = await browser.getUrl();
      const text = await a.pageText();
      assert.ok(!/\/renter\/dashboard$/.test(url) || /403|Forbidden|not allowed|unauthori/i.test(text), `admin reached the renter dashboard: ${url}`);
    });

    it('HIT-16 logging out ends the session; the dashboard then asks to log in again (FR-03)', async () => {
      await browser.url('/admin/dashboard');
      await freshSession();
      await loginAdmin();
      // Log out sits in the account menu (and, on member pages, in the sidebar); click the visible one.
      await a.scrollClick('button[aria-label="Account menu"]');
      await browser.pause(500);
      await browser.execute(() => Array.from(document.querySelectorAll('button[wire\\:click="logout"]')).find((b) => b.offsetParent !== null).click());
      await a.waitForUrl(/\/(login)?$/);
      await browser.url('/admin/dashboard');
      await a.waitForUrl(/\/login$/);
    });
  });
});
