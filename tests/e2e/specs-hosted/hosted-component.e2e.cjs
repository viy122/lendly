// Hosted component tests: forms and widgets on the deployed site and their validation messages.
// Every input here is rejected by validation, so no account, email or record is created.
const assert = require('assert');
const a = require('../support/actions.cjs');
const { freshSession } = require('../support/session.cjs');
const LoginPage = require('../pages/LoginPage.cjs');

// A unique address that is never registered, so a failed login cannot lock a real account.
const unknownEmail = () => `qa.hosted.nobody.${Date.now().toString(36)}@gmail.com`;

async function fillRegistration(email, password, confirmation = password) {
  await freshSession();
  await browser.url('/register');
  await a.type('#name', 'QA Hosted Check');
  await a.type('#email', email);
  await a.type('#password', password);
  await a.type('#password_confirmation', confirmation);
  await a.submitWireForm('register');
}

describe('Hosted component tests', () => {
  describe('Login form', () => {
    it('HUT-01 login form blocks an empty submit (FR-03, NFR-10)', async () => {
      await LoginPage.open();
      await (await LoginPage.submitButton).click();
      const invalid = await browser.execute(() => !document.querySelector('#email').checkValidity());
      assert.ok(invalid, 'empty email was accepted');
      assert.ok((await browser.getUrl()).includes('/login'));
    });

    it('HUT-02 login form rejects an unknown account with a clear message (FR-03, NFR-10)', async () => {
      await LoginPage.open();
      await LoginPage.loginAs(unknownEmail(), 'Wrong-Passw0rd!');
      await a.waitForText('These credentials do not match our records.');
    });

    it('HUT-03 login page offers "Continue with Google" (FR-55)', async () => {
      await LoginPage.open();
      const google = await $('[wire\\:click="startGoogleSignIn"]');
      await google.waitForDisplayed();
      assert.ok(/google/i.test(await google.getText()), 'Google button has no label');
      assert.ok(await google.isEnabled(), 'Google button is disabled');
    });
  });

  describe('Registration form', () => {
    it('HUT-04 registration rejects a non-Gmail address (FR-01)', async () => {
      await fillRegistration('qa.hosted@yahoo.com', 'Qa-Passw0rd!2026');
      await a.waitForText('Enter a valid Gmail address ending in @gmail.com.');
      assert.ok((await browser.getUrl()).includes('/register'));
    });

    it('HUT-05 registration rejects a mismatched password confirmation (FR-01, FR-56)', async () => {
      await fillRegistration(unknownEmail(), 'Qa-Passw0rd!2026', 'Different-Passw0rd!');
      await a.waitForText('confirmation does not match');
      assert.ok((await browser.getUrl()).includes('/register'));
    });

    it('HUT-06 registration rejects a weak password without uppercase or symbol (FR-56)', async () => {
      await fillRegistration(unknownEmail(), 'password123');
      await a.waitForText('must contain at least one');
      assert.ok((await browser.getUrl()).includes('/register'));
    });
  });

  describe('Password reset form', () => {
    it('HUT-07 forgot-password form requires an email before sending (FR-57, NFR-10)', async () => {
      await freshSession();
      await browser.url('/forgot-password');
      const email = await $('#email');
      await email.waitForDisplayed();
      await (await $('form button[type="submit"]')).click();
      const invalid = await browser.execute(() => !document.querySelector('#email').checkValidity());
      assert.ok(invalid, 'empty email was accepted');
      assert.ok((await browser.getUrl()).includes('/forgot-password'));
    });
  });

  describe('Marketplace search', () => {
    it('HUT-08 a search with no matches shows the empty state (FR-09)', async () => {
      await browser.url('/listings');
      await a.type('input[wire\\:model\\.live\\.debounce\\.400ms="keyword"]', 'zzqx-no-such-item');
      await a.waitForText('No listings match your filters');
    });

    it('HUT-09 the filters panel opens with the price filter (FR-09)', async () => {
      await browser.url('/listings');
      await a.scrollClick('button[aria-controls="listing-filters"]');
      await (await $('input[wire\\:model\\.live\\.debounce\\.400ms="maxPrice"]')).waitForDisplayed();
    });
  });
});
