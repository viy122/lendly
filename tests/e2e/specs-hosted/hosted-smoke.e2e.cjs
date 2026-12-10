// Hosted smoke tests: the deployed site is up, served over HTTPS, and its main public pages open.
// View-only: nothing is created or changed on the hosted site.
const assert = require('assert');
const a = require('../support/actions.cjs');
const { freshSession } = require('../support/session.cjs');

const origin = () => new URL(browser.options.baseUrl).origin;

describe('Hosted smoke tests', () => {
  it('HSM-01 home page loads over HTTPS with the Lendly heading (NFR-04)', async () => {
    await freshSession();
    await browser.url('/');
    const h1 = await $('h1');
    await h1.waitForDisplayed();
    assert.ok((await h1.getText()).length > 0, 'empty heading');
    assert.ok((await browser.getUrl()).startsWith('https://'), 'not served over HTTPS');
    await a.assertNoServerError();
  });

  it('HSM-02 the plain http:// address redirects to https:// (NFR-08)', async () => {
    await browser.url(origin().replace('https://', 'http://') + '/login');
    await a.waitForUrl(/^https:\/\/.*\/login/);
  });

  it('HSM-03 marketplace page opens with the search box (FR-09)', async () => {
    await browser.url('/listings');
    await (await $('input[wire\\:model\\.live\\.debounce\\.400ms="keyword"]')).waitForDisplayed();
    await a.waitForTextI('Find what you need to rent');
    await a.assertNoServerError();
  });

  it('HSM-04 map page opens and draws the map tiles (FR-48)', async () => {
    await browser.url('/map');
    await browser.waitUntil(async () => (await $$('.leaflet-tile-loaded')).length > 0, { timeout: 30000, timeoutMsg: 'no map tiles loaded' });
    await a.assertNoServerError();
  });

  it('HSM-05 login page shows email, password and the log in button (FR-03)', async () => {
    await browser.url('/login');
    for (const sel of ['#email', '#password', 'form[wire\\:submit="login"] button[type="submit"]']) {
      await (await $(sel)).waitForDisplayed();
    }
  });

  it('HSM-06 registration page shows the sign-up form (FR-01)', async () => {
    await browser.url('/register');
    for (const sel of ['#name', '#email', '#password', '#password_confirmation']) {
      await (await $(sel)).waitForDisplayed();
    }
  });
});
